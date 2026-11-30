import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getDb } from '~/lib/db';
import { decryptSecret } from '~/lib/crypto';
import { apiError, json, parseBody } from '~/lib/http';
import { requireSessionUser, tooManyRequests } from '~/lib/auth/account';
import { checkTotp } from '~/lib/auth/totp';
import { findUserById, toUser, type UserRow } from '~/lib/auth/users';
import { recoveryCodesAfterEnable } from '~/lib/auth/two-factor';
import { rateLimit } from '~/lib/ratelimit';

const Body = z.object({ code: z.string().trim().min(1, 'Enter the 6-digit code from your app.').max(20) });

/**
 * POST /api/account/totp/enable { code } → 200 { user, recoveryCodes }. Turns the authenticator app on once a
 * code for the pending secret checks out. `recoveryCodes` holds 10 new codes (shown once), or null when the
 * account already has some. The code's time step counts as used, so the same code can't sign in afterwards.
 */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;

  const limit = await rateLimit(`totp-enable:${user.id}`, 10, 600);
  if (!limit.ok) return tooManyRequests(limit.retryAfter, 'Too many attempts. Try again in a few minutes.');

  const row = await findUserById(user.id);
  if (row?.totp_enabled_at)
    return apiError(409, 'totp_already_enabled', 'The authenticator app is already on.');
  if (!row?.totp_secret_enc) {
    return apiError(409, 'totp_setup_required', 'Start with POST /api/account/totp/setup to get a secret.');
  }

  const result = await checkTotp(user.id, decryptSecret(row.totp_secret_enc), parsed.data.code);
  if (result !== 'ok') {
    const message =
      result === 'reused' ? 'That code was already used. Wait for the next one.' : 'That code is incorrect.';
    return apiError(422, result === 'reused' ? 'code_reused' : 'invalid_code', message, { code: message });
  }

  const db = await getDb();
  const updated = await db.one<UserRow>(
    'UPDATE users SET totp_enabled_at = now() WHERE id = $1 AND totp_enabled_at IS NULL RETURNING *',
    [user.id],
  );
  if (!updated) return apiError(409, 'totp_already_enabled', 'The authenticator app is already on.');
  const recoveryCodes = await recoveryCodesAfterEnable(user.id);
  return json({ user: toUser(updated), recoveryCodes });
};
