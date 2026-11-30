import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getDb } from '~/lib/db';
import { newId } from '~/lib/crypto';
import { apiError, json, parseBody } from '~/lib/http';
import { hashPassword, passwordProblem } from '~/lib/auth/password';
import { findUserByEmail, normalizeEmail, toUser, type UserRow } from '~/lib/auth/users';
import { startSession } from '~/lib/auth/session';
import { sendVerificationEmail } from '~/lib/auth/account';
import { rateLimit } from '~/lib/ratelimit';
import { clientIp } from '~/lib/request';

const Body = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(80, 'Name must be at most 80 characters.'),
  email: z.string().trim().pipe(z.email('Enter a valid email address.').max(254)),
  // Checked in the schema so one response lists every invalid field, password included.
  password: z.string().superRefine((value, ctx) => {
    const problem = passwordProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  }),
});

/**
 * POST /api/auth/signup → 201 { user }. Signs the new user in and emails a verification link (verifying is
 * optional). Two-factor is opt-in later, in /account.
 */
export const POST: APIRoute = async (context) => {
  // Generous per-IP limit: a test suite signs up a fresh account per test, all from one machine.
  // Every reference test signs up its own account; the local test server raises this via SIGNUP_RATE_LIMIT.
  const max = Number(process.env.SIGNUP_RATE_LIMIT) || 300;
  const limit = await rateLimit(`signup:${clientIp(context)}`, max, 3600);
  if (!limit.ok) {
    return apiError(429, 'rate_limited', 'Too many signups from this address. Try again later.', undefined, {
      'retry-after': String(limit.retryAfter),
    });
  }
  const parsed = await parseBody(context.request, Body);
  if ('response' in parsed) return parsed.response;
  const { name, password } = parsed.data;
  const email = normalizeEmail(parsed.data.email);

  if (await findUserByEmail(email)) {
    return apiError(409, 'email_taken', 'An account with this email already exists.', {
      email: 'An account with this email already exists.',
    });
  }

  const db = await getDb();
  const row = await db.one<UserRow>(
    'INSERT INTO users (id, email, name, password_hash) VALUES ($1, $2, $3, $4) RETURNING *',
    [newId('usr'), email, name, await hashPassword(password)],
  );
  await startSession(context.cookies, row!.id, context.request.headers.get('user-agent'));
  // A failed send is recorded and can be retried from /account; it never blocks the signup.
  await sendVerificationEmail(row!, context.url);
  return json({ user: toUser(row!) }, 201);
};
