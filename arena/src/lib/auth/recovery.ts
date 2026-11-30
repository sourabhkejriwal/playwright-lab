/**
 * Recovery codes: 10 one-time codes like `k7m2p-x9q4t`, shown once and stored as HMACs. Generating a new set
 * replaces the old one, so old codes stop working.
 */
import { randomBytes } from 'node:crypto';
import { getDb, type Db } from '../db';
import { newId, sign } from '../crypto';

export const RECOVERY_CODE_COUNT = 10;
// No 0/o, 1/l/i: codes are typed by hand.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

function randomCode(): string {
  const bytes = randomBytes(10);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

const normalize = (code: string): string => code.trim().toLowerCase().replace(/[\s-]/g, '');
const hashCode = (userId: string, code: string): string => sign(`recovery:${userId}:${normalize(code)}`);

/** Replaces the user's recovery codes and returns the new ones (the only time they are visible). */
export async function generateRecoveryCodes(userId: string, db?: Db): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, randomCode);
  const run = async (tx: Db) => {
    await tx.query('DELETE FROM auth_recovery_codes WHERE user_id = $1', [userId]);
    for (const code of codes) {
      await tx.query('INSERT INTO auth_recovery_codes (id, user_id, code_hash) VALUES ($1, $2, $3)', [
        newId('rec'),
        userId,
        hashCode(userId, code),
      ]);
    }
  };
  if (db) await run(db);
  else await (await getDb()).tx(run);
  return codes;
}

export async function remainingRecoveryCodes(userId: string): Promise<number> {
  const db = await getDb();
  const row = await db.one<{ n: number }>(
    'SELECT count(*)::integer AS n FROM auth_recovery_codes WHERE user_id = $1 AND used_at IS NULL',
    [userId],
  );
  return row?.n ?? 0;
}

/** Uses up a recovery code. True when it was valid and unused. */
export async function useRecoveryCode(userId: string, code: string): Promise<boolean> {
  if (normalize(code).length !== 10) return false;
  const db = await getDb();
  const row = await db.one(
    `UPDATE auth_recovery_codes SET used_at = now()
     WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL RETURNING id`,
    [userId, hashCode(userId, code)],
  );
  return !!row;
}

export async function deleteRecoveryCodes(userId: string): Promise<void> {
  const db = await getDb();
  await db.query('DELETE FROM auth_recovery_codes WHERE user_id = $1', [userId]);
}
