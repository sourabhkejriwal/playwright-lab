/** Helpers shared by the account, two-factor and login handlers. */
import type { AstroCookies } from 'astro';
import { getDb } from '../db';
import { sha256 } from '../crypto';
import { apiError } from '../http';
import { rateLimit } from '../ratelimit';
import { sendEmail, type SendResult } from '../email';
import { verifyEmailTemplate, resetPasswordTemplate } from '../email/templates';
import { requireUser } from './guard';
import { verifyPassword } from './password';
import { SESSION_COOKIE } from './session';
import { findUserById, type User } from './users';
import { createLinkToken } from './link-tokens';
import { demoAccountForbidden } from './demo';
import { remainingRecoveryCodes } from './recovery';

/**
 * Like requireUser(), but security settings (two-factor, password, new API tokens) also need a real session:
 * an API token alone gets 403, so a leaked token can't lock its owner out or mint more tokens.
 * Shared demo accounts get 403 demo_account: one visitor must not lock the others out.
 */
export function requireSessionUser(locals: App.Locals): User | Response {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  if (user.isDemo) return demoAccountForbidden();
  if (locals.authVia !== 'session') {
    return apiError(
      403,
      'session_required',
      'This action needs a signed-in browser session, not an API token.',
    );
  }
  return user;
}

export function tooManyRequests(retryAfter: number, message: string, code = 'rate_limited'): Response {
  return apiError(429, code, message, undefined, { 'retry-after': String(retryAfter) });
}

/**
 * Re-checks the user's password before a sensitive change. Returns null when it matches, otherwise the error
 * Response (422 invalid_password with `fields[field]`, or 429 after 10 wrong tries in 15 minutes).
 */
export async function confirmPassword(
  userId: string,
  password: string,
  field = 'password',
): Promise<Response | null> {
  const limit = await rateLimit(`password-check:${userId}`, 10, 900);
  if (!limit.ok)
    return tooManyRequests(limit.retryAfter, 'Too many password attempts. Try again in a few minutes.');
  const row = await findUserById(userId);
  if (row && (await verifyPassword(password, row.password_hash))) return null;
  return apiError(422, 'invalid_password', 'The password is incorrect.', {
    [field]: 'The password is incorrect.',
  });
}

/**
 * The origin used in links inside emails: SITE_URL when set, else Vercel's own deployment URL, else the
 * request's origin. (Astro ignores the Host and X-Forwarded-Host headers unless `security.allowedDomains` is
 * configured, so behind a proxy the request's origin alone can't be trusted to be the public one.)
 */
export function siteOrigin(url: URL): string {
  const env = process.env;
  const vercelHost =
    env.VERCEL_ENV === 'production' ? env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL : env.VERCEL_URL;
  const origin = env.SITE_URL || (vercelHost ? `https://${vercelHost}` : url.origin);
  return origin.replace(/\/$/, '');
}

export async function sendVerificationEmail(
  user: Pick<User, 'id' | 'name' | 'email'>,
  url: URL,
): Promise<SendResult> {
  const token = await createLinkToken(user.id, 'verify_email');
  const link = `${siteOrigin(url)}/verify-email?token=${encodeURIComponent(token)}`;
  return sendEmail({ to: user.email, userId: user.id, ...verifyEmailTemplate(user.name, link) });
}

export async function sendResetEmail(
  user: Pick<User, 'id' | 'name' | 'email'>,
  url: URL,
): Promise<SendResult> {
  const token = await createLinkToken(user.id, 'reset_password');
  const link = `${siteOrigin(url)}/reset-password?token=${encodeURIComponent(token)}`;
  return sendEmail({ to: user.email, userId: user.id, ...resetPasswordTemplate(user.name, link) });
}

export interface SecurityStatus {
  emailVerified: boolean;
  totpEnabled: boolean;
  emailOtpEnabled: boolean;
  recoveryCodesRemaining: number;
}

export async function securityStatus(user: User): Promise<SecurityStatus> {
  return {
    emailVerified: user.emailVerified,
    totpEnabled: user.totpEnabled,
    emailOtpEnabled: user.emailOtpEnabled,
    recoveryCodesRemaining:
      user.totpEnabled || user.emailOtpEnabled ? await remainingRecoveryCodes(user.id) : 0,
  };
}

/** "On (authenticator app, email)" / "Off". */
export function twoFactorSummary(status: Pick<SecurityStatus, 'totpEnabled' | 'emailOtpEnabled'>): string {
  const methods = [status.totpEnabled && 'authenticator app', status.emailOtpEnabled && 'email'].filter(
    Boolean,
  );
  return methods.length ? `On (${methods.join(', ')})` : 'Off';
}

export interface SessionInfo {
  id: string;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  current: boolean;
}

/** The id of the session the request came in with, if any. */
export async function currentSessionId(cookies: AstroCookies): Promise<string | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const row = await db.one<{ id: string }>('SELECT id FROM sessions WHERE token_hash = $1', [sha256(token)]);
  return row?.id ?? null;
}

export async function listSessions(userId: string, currentId: string | null): Promise<SessionInfo[]> {
  const db = await getDb();
  const rows = await db.query<{ id: string; user_agent: string | null; created_at: Date; expires_at: Date }>(
    `SELECT id, user_agent, created_at, expires_at FROM sessions
     WHERE user_id = $1 AND expires_at > now() ORDER BY created_at DESC, id DESC LIMIT 50`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    userAgent: r.user_agent,
    createdAt: new Date(r.created_at).toISOString(),
    expiresAt: new Date(r.expires_at).toISOString(),
    current: r.id === currentId,
  }));
}

/** Ends every session of the user except `keepId`. Returns how many were ended. */
export async function endOtherSessions(userId: string, keepId: string | null): Promise<number> {
  const db = await getDb();
  const rows = await db.query(
    'DELETE FROM sessions WHERE user_id = $1 AND ($2::text IS NULL OR id <> $2::text) RETURNING id',
    [userId, keepId],
  );
  return rows.length;
}
