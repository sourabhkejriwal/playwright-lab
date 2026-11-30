/**
 * Six-digit codes sent by email. Stored as an HMAC (keyed with APP_SECRET), valid for 10 minutes, single use,
 * and dead after 5 wrong tries. Sending a new code retires the previous one for the same purpose.
 */
import { getDb } from '../db';
import { newId, numericCode, safeEqual, sign } from '../crypto';
import { cleanCode } from './totp';

export type EmailCodePurpose = 'enable_email_otp' | 'login';
export type EmailCodeCheck = 'ok' | 'invalid' | 'expired' | 'too_many_attempts';

export const EMAIL_CODE_MINUTES = 10;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

const hashCode = (userId: string, purpose: EmailCodePurpose, code: string): string =>
  sign(`email-code:${userId}:${purpose}:${code}`);

export async function issueEmailCode(userId: string, purpose: EmailCodePurpose): Promise<string> {
  const code = numericCode(6);
  const db = await getDb();
  await db.tx(async (tx) => {
    await tx.query(
      'UPDATE auth_email_codes SET used_at = now() WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL',
      [userId, purpose],
    );
    await tx.query(
      `INSERT INTO auth_email_codes (id, user_id, purpose, code_hash, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(mins => $5))`,
      [newId('otp'), userId, purpose, hashCode(userId, purpose, code), EMAIL_CODE_MINUTES],
    );
  });
  return code;
}

export async function checkEmailCode(
  userId: string,
  purpose: EmailCodePurpose,
  code: string,
): Promise<EmailCodeCheck> {
  const db = await getDb();
  const row = await db.one<{ id: string; code_hash: string; attempts: number; active: boolean }>(
    `SELECT id, code_hash, attempts, (used_at IS NULL AND expires_at > now()) AS active
     FROM auth_email_codes WHERE user_id = $1 AND purpose = $2 ORDER BY created_at DESC, id DESC LIMIT 1`,
    [userId, purpose],
  );
  if (!row || !row.active) return 'expired';
  if (row.attempts >= EMAIL_CODE_MAX_ATTEMPTS) return 'too_many_attempts';

  const token = cleanCode(code);
  if (/^\d{6}$/.test(token) && safeEqual(hashCode(userId, purpose, token), row.code_hash)) {
    const used = await db.one(
      'UPDATE auth_email_codes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id',
      [row.id],
    );
    return used ? 'ok' : 'expired';
  }
  const updated = await db.one<{ attempts: number }>(
    'UPDATE auth_email_codes SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts',
    [row.id],
  );
  return (updated?.attempts ?? EMAIL_CODE_MAX_ATTEMPTS) >= EMAIL_CODE_MAX_ATTEMPTS
    ? 'too_many_attempts'
    : 'invalid';
}
