import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json, parseBody } from '~/lib/http';
import { finishPendingLogin, getPendingLogin, recordFailedAttempt } from '~/lib/auth/mfa';
import { findUserById, toUser } from '~/lib/auth/users';
import { startSession } from '~/lib/auth/session';
import { checkTotp } from '~/lib/auth/totp';
import { checkEmailCode } from '~/lib/auth/email-codes';
import { useRecoveryCode } from '~/lib/auth/recovery';
import { decryptSecret } from '~/lib/crypto';

const Body = z.object({
  method: z.enum(['totp', 'email', 'recovery'], 'Choose totp, email or recovery.'),
  code: z.string().trim().min(1, 'Enter the code.').max(40),
});

const expired = () =>
  apiError(401, 'mfa_session_expired', 'Your sign-in expired. Enter your password again.');

/**
 * POST /api/auth/mfa/verify { method, code } → 200 { user } and a session, finishing a pending login.
 * Wrong codes: 401 invalid_code (or code_reused / code_expired); the 5th wrong code answers
 * 429 too_many_attempts and ends the pending login.
 */
export const POST: APIRoute = async ({ cookies, request }) => {
  const pending = await getPendingLogin(cookies);
  if (!pending) return expired();
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  const { method, code } = parsed.data;

  const row = await findUserById(pending.userId);
  if (!row) return expired();

  let problem: { code: string; message: string } | null = null;
  if (method === 'totp') {
    if (!row.totp_enabled_at || !row.totp_secret_enc) {
      return apiError(409, 'method_not_enabled', 'The authenticator app is not turned on for this account.');
    }
    const result = await checkTotp(row.id, decryptSecret(row.totp_secret_enc), code, row.is_demo);
    if (result === 'reused') {
      problem = { code: 'code_reused', message: 'That code was already used. Wait for the next one.' };
    } else if (result === 'invalid') problem = { code: 'invalid_code', message: 'That code is incorrect.' };
  } else if (method === 'email') {
    if (!row.email_otp_enabled_at) {
      return apiError(409, 'method_not_enabled', 'Email codes are not turned on for this account.');
    }
    const result = await checkEmailCode(row.id, 'login', code, row.is_demo);
    if (result === 'expired') {
      problem = {
        code: 'code_expired',
        message: 'That code has expired or was already used. Send a new one.',
      };
    } else if (result !== 'ok') problem = { code: 'invalid_code', message: 'That code is incorrect.' };
  } else if (!(await useRecoveryCode(row.id, code))) {
    problem = { code: 'invalid_code', message: 'That recovery code is not valid or was already used.' };
  }

  if (problem) {
    const left = await recordFailedAttempt(cookies, pending);
    if (left === 0) {
      // Nothing to wait for: the pending login is gone, and signing in again starts a fresh one.
      return apiError(
        429,
        'too_many_attempts',
        'Too many wrong codes. Enter your password again.',
        undefined,
        {
          'retry-after': '0',
        },
      );
    }
    return apiError(401, problem.code, problem.message);
  }

  await finishPendingLogin(cookies, pending);
  await startSession(cookies, row.id, request.headers.get('user-agent'));
  return json({ user: toUser(row) });
};
