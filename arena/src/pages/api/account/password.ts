import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getDb } from '~/lib/db';
import { json, parseBody } from '~/lib/http';
import { hashPassword, passwordProblem } from '~/lib/auth/password';
import { confirmPassword, currentSessionId, endOtherSessions, requireSessionUser } from '~/lib/auth/account';
import { retireLinkTokens } from '~/lib/auth/link-tokens';

const Body = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z.string().superRefine((value, ctx) => {
      const problem = passwordProblem(value);
      if (problem) ctx.addIssue({ code: 'custom', message: problem });
    }),
  })
  .refine((b) => b.currentPassword !== b.newPassword, {
    path: ['newPassword'],
    message: 'The new password must be different.',
  });

/**
 * POST /api/account/password { currentPassword, newPassword } → 200 { ok, otherSessionsEnded }.
 * Keeps this session and ends every other one. 422 invalid_password when the current password is wrong.
 */
export const POST: APIRoute = async ({ locals, request, cookies }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;

  const wrong = await confirmPassword(user.id, parsed.data.currentPassword, 'currentPassword');
  if (wrong) return wrong;

  const db = await getDb();
  await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
    user.id,
    await hashPassword(parsed.data.newPassword),
  ]);
  await retireLinkTokens(user.id, 'reset_password');
  const otherSessionsEnded = await endOtherSessions(user.id, await currentSessionId(cookies));
  return json({ ok: true, otherSessionsEnded });
};
