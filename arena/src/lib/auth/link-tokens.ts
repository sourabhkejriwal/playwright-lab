/**
 * Single-use links sent by email (verify an address, reset a password). The token is random and only its
 * SHA-256 is stored; using it is one atomic UPDATE, so a link can't be used twice even by parallel requests.
 */
import { getDb } from '../db';
import { newId, randomToken, sha256 } from '../crypto';

export type LinkPurpose = 'verify_email' | 'reset_password';

export const LINK_MINUTES: Record<LinkPurpose, number> = { verify_email: 24 * 60, reset_password: 30 };

export async function createLinkToken(userId: string, purpose: LinkPurpose): Promise<string> {
  const token = randomToken();
  const db = await getDb();
  await db.query(
    `INSERT INTO auth_link_tokens (id, user_id, purpose, token_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
    [newId('lnk'), userId, purpose, sha256(token), LINK_MINUTES[purpose]],
  );
  return token;
}

/** The user a still-valid token belongs to, without using it up (for showing the reset form). */
export async function peekLinkToken(purpose: LinkPurpose, token: string): Promise<string | null> {
  if (!token) return null;
  const db = await getDb();
  const row = await db.one<{ user_id: string }>(
    `SELECT user_id FROM auth_link_tokens
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()`,
    [sha256(token), purpose],
  );
  return row?.user_id ?? null;
}

/** Uses the token up. Returns its user, or null when it is unknown, expired or already used. */
export async function consumeLinkToken(purpose: LinkPurpose, token: string): Promise<string | null> {
  if (!token) return null;
  const db = await getDb();
  const row = await db.one<{ user_id: string }>(
    `UPDATE auth_link_tokens SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [sha256(token), purpose],
  );
  return row?.user_id ?? null;
}

/** Retires every outstanding link of a kind for a user (e.g. all reset links once the password changed). */
export async function retireLinkTokens(userId: string, purpose: LinkPurpose): Promise<void> {
  const db = await getDb();
  await db.query(
    'UPDATE auth_link_tokens SET used_at = now() WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL',
    [userId, purpose],
  );
}
