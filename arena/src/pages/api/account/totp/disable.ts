import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getDb } from '~/lib/db';
import { apiError, json, parseBody } from '~/lib/http';
import { confirmPassword, requireSessionUser } from '~/lib/auth/account';
import { cleanUpAfterDisable } from '~/lib/auth/two-factor';

const Body = z.object({ password: z.string().min(1, 'Enter your password.') });

/** POST /api/account/totp/disable { password } → 200 { user }. Removes the authenticator secret. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  if (!user.totpEnabled) return apiError(409, 'totp_not_enabled', 'The authenticator app is not turned on.');

  const wrong = await confirmPassword(user.id, parsed.data.password);
  if (wrong) return wrong;

  const db = await getDb();
  await db.query('UPDATE users SET totp_secret_enc = NULL, totp_enabled_at = NULL WHERE id = $1', [user.id]);
  return json({ user: await cleanUpAfterDisable(user.id) });
};
