import type { APIRoute } from 'astro';
import { apiError, json } from '~/lib/http';
import { requireSessionUser, sendVerificationEmail, tooManyRequests } from '~/lib/auth/account';
import { rateLimit } from '~/lib/ratelimit';

/** POST /api/account/verify-email/resend → 200 { sentTo }. At most 3 per 10 minutes. */
export const POST: APIRoute = async ({ locals, url }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  if (user.emailVerified) return apiError(409, 'already_verified', 'Your email address is already verified.');

  const limit = await rateLimit(`verify-resend:${user.id}`, 3, 600);
  if (!limit.ok) {
    return tooManyRequests(limit.retryAfter, `Too many emails. Try again in ${limit.retryAfter} seconds.`);
  }
  const sent = await sendVerificationEmail(user, url);
  if (!sent.ok) return apiError(502, 'email_failed', 'We could not send the email. Try again in a minute.');
  return json({ sentTo: user.email });
};
