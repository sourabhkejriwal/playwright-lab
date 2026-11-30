import type { APIRoute } from 'astro';
import { apiError, json } from '~/lib/http';
import { requireSessionUser, tooManyRequests } from '~/lib/auth/account';
import { issueEmailCode } from '~/lib/auth/email-codes';
import { sendEmail } from '~/lib/email';
import { enableEmailCodesTemplate } from '~/lib/email/templates';
import { rateLimit } from '~/lib/ratelimit';

/**
 * POST /api/account/email-otp/start → 200 { sentTo }. Emails a 6-digit code (10 minutes, single use) that
 * POST /api/account/email-otp/enable confirms. At most 1 per 30 seconds and 5 per hour.
 */
export const POST: APIRoute = async ({ locals }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  if (user.emailOtpEnabled)
    return apiError(409, 'email_otp_already_enabled', 'Email codes are already turned on.');

  const burst = await rateLimit(`email-otp-start-30s:${user.id}`, 1, 30);
  if (!burst.ok) {
    return tooManyRequests(
      burst.retryAfter,
      `A code was just sent. Wait ${burst.retryAfter} seconds before asking for another.`,
    );
  }
  const hourly = await rateLimit(`email-otp-start-hour:${user.id}`, 5, 3600);
  if (!hourly.ok) return tooManyRequests(hourly.retryAfter, 'Too many codes sent. Try again later.');

  const code = await issueEmailCode(user.id, 'enable_email_otp');
  const sent = await sendEmail({ to: user.email, userId: user.id, ...enableEmailCodesTemplate(code) });
  if (!sent.ok) return apiError(502, 'email_failed', 'We could not send the email. Try again in a minute.');
  return json({ sentTo: user.email });
};
