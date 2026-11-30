import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getDb } from '~/lib/db';
import { apiError, json, parseBody } from '~/lib/http';
import { confirmPassword, requireSessionUser } from '~/lib/auth/account';
import { cleanUpAfterDisable } from '~/lib/auth/two-factor';

const Body = z.object({ password: z.string().min(1, 'Enter your password.') });

/** POST /api/account/email-otp/disable { password } → 200 { user }. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  if (!user.emailOtpEnabled) return apiError(409, 'email_otp_not_enabled', 'Email codes are not turned on.');

  const wrong = await confirmPassword(user.id, parsed.data.password);
  if (wrong) return wrong;

  const db = await getDb();
  await db.query('UPDATE users SET email_otp_enabled_at = NULL WHERE id = $1', [user.id]);
  await db.query('UPDATE auth_email_codes SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [
    user.id,
  ]);
  return json({ user: await cleanUpAfterDisable(user.id) });
};
