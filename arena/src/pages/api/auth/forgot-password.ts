import type { APIRoute } from 'astro';
import { z } from 'zod';
import { json, parseBody } from '~/lib/http';
import { findUserByEmail, normalizeEmail } from '~/lib/auth/users';
import { sendResetEmail, tooManyRequests } from '~/lib/auth/account';
import { rateLimit } from '~/lib/ratelimit';
import { clientIp } from '~/lib/request';

const Body = z.object({
  email: z.string().trim().pipe(z.email('Enter a valid email address.').max(254)),
});

const DONE = {
  ok: true,
  message: 'If an account exists for that email, we sent a link to reset the password.',
};

/**
 * POST /api/auth/forgot-password { email } → always 200 (whether or not the account exists, so the answer
 * doesn't reveal who has an account). Sends a 30-minute, single-use reset link.
 */
export const POST: APIRoute = async (context) => {
  const ipLimit = await rateLimit(`forgot-ip:${clientIp(context)}`, 100, 3600);
  if (!ipLimit.ok) return tooManyRequests(ipLimit.retryAfter, 'Too many requests. Try again later.');
  const parsed = await parseBody(context.request, Body);
  if ('response' in parsed) return parsed.response;
  const email = normalizeEmail(parsed.data.email);

  // Per address: quietly stop sending after 5 an hour, still answering 200.
  const emailLimit = await rateLimit(`forgot-email:${email}`, 5, 3600);
  const row = emailLimit.ok ? await findUserByEmail(email) : undefined;
  // Demo accounts are shared and their inbox is public: their password can't be reset.
  if (row && !row.is_demo) await sendResetEmail(row, context.url);
  return json(DONE);
};
