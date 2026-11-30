/**
 * Signing in with two-factor on: a correct password starts a *pending login* instead of a session. Its random
 * token travels in the short-lived httpOnly `arena_mfa` cookie (10 minutes), and it allows 5 wrong codes before
 * it is thrown away and the user has to enter their password again.
 */
import type { AstroCookies } from 'astro';
import { getDb } from '../db';
import { newId, randomToken, sha256 } from '../crypto';
import type { UserRow } from './users';
import { remainingRecoveryCodes } from './recovery';

export const MFA_COOKIE = 'arena_mfa';
export const PENDING_LOGIN_MINUTES = 10;
export const PENDING_LOGIN_MAX_ATTEMPTS = 5;

export type MfaMethod = 'totp' | 'email' | 'recovery';

// Secure cookies on Vercel, which is always HTTPS. A local `pnpm start` serves plain http://localhost, where
// Playwright's API client won't send Secure cookies.
const secure = (): boolean => !!process.env.VERCEL && !process.env.ARENA_INSECURE_COOKIES;

/** The two-factor methods a user has turned on (recovery codes are a fallback, not a method of their own). */
export function enabledMethods(
  row: Pick<UserRow, 'totp_enabled_at' | 'email_otp_enabled_at'>,
): ('totp' | 'email')[] {
  const methods: ('totp' | 'email')[] = [];
  if (row.totp_enabled_at) methods.push('totp');
  if (row.email_otp_enabled_at) methods.push('email');
  return methods;
}

/** The methods the sign-in step offers: the enabled ones, plus recovery codes while any are left. */
export async function loginMethods(row: UserRow): Promise<MfaMethod[]> {
  const methods: MfaMethod[] = enabledMethods(row);
  if (methods.length && (await remainingRecoveryCodes(row.id)) > 0) methods.push('recovery');
  return methods;
}

/** `shared`: a demo account many people sign in to at once, so one login must not cancel another's. */
export async function startPendingLogin(
  cookies: AstroCookies,
  userId: string,
  shared = false,
): Promise<void> {
  const db = await getDb();
  const token = randomToken();
  // One pending login per user at a time (except on shared demo accounts).
  if (shared) await db.query('DELETE FROM auth_pending_logins WHERE expires_at < now()');
  else await db.query('DELETE FROM auth_pending_logins WHERE user_id = $1 OR expires_at < now()', [userId]);
  await db.query(
    `INSERT INTO auth_pending_logins (id, token_hash, user_id, expires_at)
     VALUES ($1, $2, $3, now() + make_interval(mins => $4))`,
    [newId('mfa'), sha256(token), userId, PENDING_LOGIN_MINUTES],
  );
  cookies.set(MFA_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(),
    maxAge: PENDING_LOGIN_MINUTES * 60,
  });
}

export interface PendingLogin {
  id: string;
  userId: string;
  attempts: number;
}

export async function getPendingLogin(cookies: AstroCookies): Promise<PendingLogin | null> {
  const token = cookies.get(MFA_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const row = await db.one<{ id: string; user_id: string; attempts: number }>(
    'SELECT id, user_id, attempts FROM auth_pending_logins WHERE token_hash = $1 AND expires_at > now()',
    [sha256(token)],
  );
  if (!row || row.attempts >= PENDING_LOGIN_MAX_ATTEMPTS) return null;
  return { id: row.id, userId: row.user_id, attempts: row.attempts };
}

/** Counts a wrong code. Returns how many tries are left; at 0 the pending login is gone. */
export async function recordFailedAttempt(cookies: AstroCookies, pending: PendingLogin): Promise<number> {
  const db = await getDb();
  const row = await db.one<{ attempts: number }>(
    'UPDATE auth_pending_logins SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts',
    [pending.id],
  );
  const left = Math.max(0, PENDING_LOGIN_MAX_ATTEMPTS - (row?.attempts ?? PENDING_LOGIN_MAX_ATTEMPTS));
  if (left === 0) await finishPendingLogin(cookies, pending);
  return left;
}

export async function finishPendingLogin(cookies: AstroCookies, pending: PendingLogin): Promise<void> {
  const db = await getDb();
  await db.query('DELETE FROM auth_pending_logins WHERE id = $1', [pending.id]);
  cookies.delete(MFA_COOKIE, { path: '/' });
}
