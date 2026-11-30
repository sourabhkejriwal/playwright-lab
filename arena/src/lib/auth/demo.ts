/**
 * Shared demo accounts with published credentials, so anyone can log in without signing up. They are created
 * (or repaired) right after migrations on every cold start.
 *
 * Because many people use them at once:
 * - their password, two-factor settings, recovery codes, sessions list and API tokens can't be changed
 *   (403 demo_account), or one visitor could lock everyone else out;
 * - logins don't cancel each other, any recent email code works, and an authenticator code can be reused
 *   within its 30-second window;
 * - login and code rate limits count per visitor IP, not per account;
 * - their practice-app data is wiped daily by the cleanup cron (apps re-seed it on the next visit).
 * For tests that must not collide with anyone, sign up a fresh account instead.
 */
import type { Db } from '../db';
import { encryptSecret } from '../crypto';
import { apiError } from '../http';
import { hashPassword } from './password';

export type DemoKind = 'standard' | 'totp' | 'email' | 'locked';

export interface DemoAccount {
  id: string;
  kind: DemoKind;
  email: string;
  name: string;
  /** One line for the login page and the practice README. */
  note: string;
}

export const DEMO_PASSWORD = 'Demo-pass-1';
/** The authenticator secret of the TOTP demo account (base32). Published on purpose. */
export const DEMO_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'usr_demo_standard',
    kind: 'standard',
    email: 'demo@inbox.test',
    name: 'Demo User',
    note: 'Plain login, no two-factor.',
  },
  {
    id: 'usr_demo_totp',
    kind: 'totp',
    email: 'demo-totp@inbox.test',
    name: 'Demo TOTP User',
    note: `Authenticator-app two-factor. Secret: ${DEMO_TOTP_SECRET}`,
  },
  {
    id: 'usr_demo_email',
    kind: 'email',
    email: 'demo-email@inbox.test',
    name: 'Demo Email-Code User',
    note: 'Email-code two-factor. Codes arrive in the public test inbox.',
  },
  {
    id: 'usr_demo_locked',
    kind: 'locked',
    email: 'demo-locked@inbox.test',
    name: 'Demo Locked User',
    note: 'Always refused: "This account is locked."',
  },
];

const demoEmails = new Set(DEMO_ACCOUNTS.map((a) => a.email));
export const isDemoEmail = (email: string): boolean => demoEmails.has(email.trim().toLowerCase());

export const demoAccountForbidden = (): Response =>
  apiError(
    403,
    'demo_account',
    "Demo accounts are shared, so their password, two-factor and token settings can't be changed. Sign up for your own account to try this.",
  );

/** Creates any missing demo account and resets the settings that make each one what it is. Idempotent. */
export async function ensureDemoAccounts(db: Db): Promise<void> {
  const existing = new Set(
    (
      await db.query<{ id: string }>('SELECT id FROM users WHERE id = ANY($1)', [
        DEMO_ACCOUNTS.map((a) => a.id),
      ])
    ).map((r) => r.id),
  );
  for (const account of DEMO_ACCOUNTS) {
    if (!existing.has(account.id)) {
      await db.query(
        `INSERT INTO users (id, email, name, password_hash, email_verified_at, is_demo)
         VALUES ($1, $2, $3, $4, now(), true) ON CONFLICT DO NOTHING`,
        [account.id, account.email, account.name, await hashPassword(DEMO_PASSWORD)],
      );
    }
    const totp = account.kind === 'totp';
    await db.query(
      `UPDATE users SET
         is_demo = true,
         email_verified_at = coalesce(email_verified_at, now()),
         totp_secret_enc = CASE WHEN $2 THEN coalesce(totp_secret_enc, $3) ELSE NULL END,
         totp_enabled_at = CASE WHEN $2 THEN coalesce(totp_enabled_at, now()) ELSE NULL END,
         email_otp_enabled_at = CASE WHEN $4 THEN coalesce(email_otp_enabled_at, now()) ELSE NULL END,
         locked_at = CASE WHEN $5 THEN coalesce(locked_at, now()) ELSE NULL END
       WHERE id = $1`,
      [
        account.id,
        totp,
        totp ? encryptSecret(DEMO_TOTP_SECRET) : null,
        account.kind === 'email',
        account.kind === 'locked',
      ],
    );
  }
}
