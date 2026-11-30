import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getDb } from '~/lib/db';
import { apiError, json, parseBody } from '~/lib/http';
import { hashPassword, passwordProblem } from '~/lib/auth/password';
import { endAllSessions } from '~/lib/auth/session';
import { consumeLinkToken, peekLinkToken, retireLinkTokens } from '~/lib/auth/link-tokens';
import { tooManyRequests } from '~/lib/auth/account';
import { rateLimit } from '~/lib/ratelimit';
import { clientIp } from '~/lib/request';

const Body = z.object({
  token: z.string().trim().min(1, 'The reset link is missing its token.').max(200),
  password: z.string().superRefine((value, ctx) => {
    const problem = passwordProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  }),
});

/**
 * POST /api/auth/reset-password { token, password } → 200 { ok: true }. The token works once; every session of
 * the account is ended, so the user logs in again with the new password. 400 invalid_token otherwise.
 */
export const POST: APIRoute = async (context) => {
  const limit = await rateLimit(`reset-ip:${clientIp(context)}`, 100, 3600);
  if (!limit.ok) return tooManyRequests(limit.retryAfter, 'Too many requests. Try again later.');
  const parsed = await parseBody(context.request, Body);
  if ('response' in parsed) return parsed.response;
  const { token, password } = parsed.data;

  const invalid = () =>
    apiError(400, 'invalid_token', 'This reset link is invalid, expired or already used. Ask for a new one.');
  // Peek first so a weak-password 422 doesn't use the link up; then use it atomically.
  if (!(await peekLinkToken('reset_password', token))) return invalid();
  const userId = await consumeLinkToken('reset_password', token);
  if (!userId) return invalid();

  const db = await getDb();
  await db.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, await hashPassword(password)]);
  await retireLinkTokens(userId, 'reset_password');
  await db.query('DELETE FROM auth_pending_logins WHERE user_id = $1', [userId]);
  await endAllSessions(userId);
  return json({ ok: true });
};
