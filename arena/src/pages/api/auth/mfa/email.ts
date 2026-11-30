import type { APIRoute } from 'astro';
import { apiError, json } from '~/lib/http';
import { getPendingLogin } from '~/lib/auth/mfa';
import { findUserById } from '~/lib/auth/users';
import { issueEmailCode } from '~/lib/auth/email-codes';
import { tooManyRequests } from '~/lib/auth/account';
import { sendEmail } from '~/lib/email';
import { loginCodeTemplate } from '~/lib/email/templates';
import { rateLimit } from '~/lib/ratelimit';

/**
 * POST /api/auth/mfa/email → 200 { sentTo } after emailing a sign-in code to a user in a pending login.
 * At most 1 code per 30 seconds and 5 per hour per user (429 with retry-after).
 */
export const POST: APIRoute = async ({ cookies }) => {
  const pending = await getPendingLogin(cookies);
  if (!pending)
    return apiError(401, 'mfa_session_expired', 'Your sign-in expired. Enter your password again.');
  const row = await findUserById(pending.userId);
  if (!row?.email_otp_enabled_at) {
    return apiError(409, 'method_not_enabled', 'Email codes are not turned on for this account.');
  }

  const burst = await rateLimit(`mfa-email-30s:${row.id}`, 1, 30);
  if (!burst.ok) {
    return tooManyRequests(
      burst.retryAfter,
      `A code was just sent. Wait ${burst.retryAfter} seconds before asking for another.`,
    );
  }
  const hourly = await rateLimit(`mfa-email-hour:${row.id}`, 5, 3600);
  if (!hourly.ok) return tooManyRequests(hourly.retryAfter, 'Too many codes sent. Try again later.');

  const code = await issueEmailCode(row.id, 'login');
  const sent = await sendEmail({ to: row.email, userId: row.id, ...loginCodeTemplate(code) });
  if (!sent.ok) return apiError(502, 'email_failed', 'We could not send the email. Try again in a minute.');
  return json({ sentTo: row.email });
};
