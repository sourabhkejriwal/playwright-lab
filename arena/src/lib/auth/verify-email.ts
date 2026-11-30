import { getDb } from '../db';
import { consumeLinkToken, retireLinkTokens } from './link-tokens';

/** Uses a verification link. Returns the verified address, or null for a bad, expired or used token. */
export async function verifyEmailToken(token: string): Promise<string | null> {
  const userId = await consumeLinkToken('verify_email', token);
  if (!userId) return null;
  const db = await getDb();
  const row = await db.one<{ email: string }>(
    'UPDATE users SET email_verified_at = coalesce(email_verified_at, now()) WHERE id = $1 RETURNING email',
    [userId],
  );
  await retireLinkTokens(userId, 'verify_email');
  return row?.email ?? null;
}
