/** Turning two-factor methods on and off, shared by the account endpoints. */
import { getDb } from '../db';
import { findUserById, toUser, type User } from './users';
import { enabledMethods } from './mfa';
import { deleteRecoveryCodes, generateRecoveryCodes, remainingRecoveryCodes } from './recovery';

/**
 * Called after a method was switched on. Recovery codes are created with the first method (and whenever none
 * are left); a second method keeps the existing set, so codes saved earlier still work.
 * Returns the new codes to show once, or null.
 */
export async function recoveryCodesAfterEnable(userId: string): Promise<string[] | null> {
  if ((await remainingRecoveryCodes(userId)) > 0) return null;
  return generateRecoveryCodes(userId);
}

/** Called after a method was switched off: with no method left, the recovery codes go too. */
export async function cleanUpAfterDisable(userId: string): Promise<User> {
  const row = (await findUserById(userId))!;
  if (enabledMethods(row).length === 0) {
    await deleteRecoveryCodes(userId);
    const db = await getDb();
    await db.query('DELETE FROM auth_pending_logins WHERE user_id = $1', [userId]);
  }
  return toUser(row);
}
