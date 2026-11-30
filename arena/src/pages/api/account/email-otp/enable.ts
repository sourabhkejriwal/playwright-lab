import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getDb } from '~/lib/db';
import { apiError, json, parseBody } from '~/lib/http';
import { requireSessionUser } from '~/lib/auth/account';
import { checkEmailCode } from '~/lib/auth/email-codes';
import { toUser, type UserRow } from '~/lib/auth/users';
import { recoveryCodesAfterEnable } from '~/lib/auth/two-factor';

const Body = z.object({ code: z.string().trim().min(1, 'Enter the 6-digit code we emailed you.').max(20) });

const problems = {
  invalid: ['invalid_code', 'That code is incorrect.'],
  expired: ['code_expired', 'That code has expired or was already used. Send a new one.'],
  too_many_attempts: ['too_many_attempts', 'Too many wrong codes. Send a new one.'],
} as const;

/**
 * POST /api/account/email-otp/enable { code } → 200 { user, recoveryCodes }. Turns email codes on.
 * 422 invalid_code, code_expired or too_many_attempts (after 5 wrong tries the code is dead).
 */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  if (user.emailOtpEnabled)
    return apiError(409, 'email_otp_already_enabled', 'Email codes are already turned on.');

  const result = await checkEmailCode(user.id, 'enable_email_otp', parsed.data.code);
  if (result !== 'ok') {
    const [code, message] = problems[result];
    return apiError(422, code, message, { code: message });
  }

  const db = await getDb();
  const updated = await db.one<UserRow>(
    'UPDATE users SET email_otp_enabled_at = now() WHERE id = $1 AND email_otp_enabled_at IS NULL RETURNING *',
    [user.id],
  );
  if (!updated) return apiError(409, 'email_otp_already_enabled', 'Email codes are already turned on.');
  const recoveryCodes = await recoveryCodesAfterEnable(user.id);
  return json({ user: toUser(updated), recoveryCodes });
};
