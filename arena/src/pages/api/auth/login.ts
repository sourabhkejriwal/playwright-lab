import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json, parseBody } from '~/lib/http';
import { verifyPassword } from '~/lib/auth/password';
import { findUserByEmail, normalizeEmail, toUser } from '~/lib/auth/users';
import { startSession } from '~/lib/auth/session';
import { rateLimit } from '~/lib/ratelimit';

const Body = z.object({
  email: z.string().trim().min(1, 'Enter your email.'),
  password: z.string().min(1, 'Enter your password.'),
});

/** POST /api/auth/login → 200 { user } with a session cookie, or 401 invalid_credentials. */
export const POST: APIRoute = async (context) => {
  const parsed = await parseBody(context.request, Body);
  if ('response' in parsed) return parsed.response;
  const email = normalizeEmail(parsed.data.email);

  const limit = await rateLimit(`login:${email}`, 10, 900);
  if (!limit.ok) {
    return apiError(429, 'rate_limited', 'Too many sign-in attempts. Try again in a few minutes.', undefined, {
      'retry-after': String(limit.retryAfter),
    });
  }

  const row = await findUserByEmail(email);
  if (!row || !(await verifyPassword(parsed.data.password, row.password_hash))) {
    return apiError(401, 'invalid_credentials', 'Email or password is incorrect.');
  }

  await startSession(context.cookies, row.id, context.request.headers.get('user-agent'));
  return json({ user: toUser(row) });
};
