import type { APIRoute } from 'astro';
import { getDb } from '~/lib/db';
import { encryptSecret } from '~/lib/crypto';
import { apiError, json } from '~/lib/http';
import { requireSessionUser } from '~/lib/auth/account';
import { newTotpSecret, totpSetupDetails } from '~/lib/auth/totp';

/**
 * POST /api/account/totp/setup → 200 { secret, otpauthUrl, qrDataUrl }. Stores a new pending secret
 * (encrypted). Nothing changes for sign-in until POST /api/account/totp/enable confirms a code.
 */
export const POST: APIRoute = async ({ locals }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  if (user.totpEnabled) {
    return apiError(
      409,
      'totp_already_enabled',
      'The authenticator app is already turned on. Turn it off first.',
    );
  }
  const secret = newTotpSecret();
  const db = await getDb();
  await db.query('UPDATE users SET totp_secret_enc = $2 WHERE id = $1 AND totp_enabled_at IS NULL', [
    user.id,
    encryptSecret(secret),
  ]);
  return json(await totpSetupDetails(secret, user.email));
};
