import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json, parseBody } from '~/lib/http';
import { verifyPassword } from '~/lib/auth/password';
import { findUserByEmail, normalizeEmail, toUser } from '~/lib/auth/users';
import { startSession } from '~/lib/auth/session';
import { loginMethods, startPendingLogin } from '~/lib/auth/mfa';
import { rateLimit } from '~/lib/ratelimit';
import { clientIp } from '~/lib/request';
import { isDemoEmail } from '~/lib/auth/demo';

const Body = z.object({
  email: z.string().trim().min(1, 'Enter your email.'),
  password: z.string().min(1, 'Enter your password.'),
});

/**
 * POST /api/auth/login
 *   → 200 { user } with a session cookie, for users without two-factor;
 *   → 200 { mfaRequired: true, methods } with a 10-minute `arena_mfa` cookie, for users with two-factor on:
 *     finish with POST /api/auth/mfa/verify;
 *   → 401 invalid_credentials, 403 account_locked, 429 rate_limited.
 */
export const POST: APIRoute = async (context) => {
  const parsed = await parseBody(context.request, Body);
  if ('response' in parsed) return parsed.response;
  const email = normalizeEmail(parsed.data.email);

  // Shared demo accounts are limited per visitor, so one person can't lock everyone out.
  // Their passwords are public anyway, and a practice suite logs in to them many times.
  const demoLogin = isDemoEmail(email);
  const key = demoLogin ? `login:${email}:${clientIp(context)}` : `login:${email}`;
  const limit = await rateLimit(key, demoLogin ? 100 : 10, 900);
  if (!limit.ok) {
    return apiError(
      429,
      'rate_limited',
      'Too many sign-in attempts. Try again in a few minutes.',
      undefined,
      {
        'retry-after': String(limit.retryAfter),
      },
    );
  }

  const row = await findUserByEmail(email);
  if (!row || !(await verifyPassword(parsed.data.password, row.password_hash))) {
    return apiError(401, 'invalid_credentials', 'Email or password is incorrect.');
  }

  if (row.locked_at) {
    return apiError(403, 'account_locked', 'This account is locked. Contact support to unlock it.');
  }

  const methods = await loginMethods(row);
  if (methods.length) {
    await startPendingLogin(context.cookies, row.id, row.is_demo);
    return json({ mfaRequired: true, methods });
  }

  await startSession(context.cookies, row.id, context.request.headers.get('user-agent'));
  return json({ user: toUser(row) });
};
