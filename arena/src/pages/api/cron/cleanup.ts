import type { APIRoute } from 'astro';
import { getDb } from '~/lib/db';
import { apiError, json } from '~/lib/http';
import { safeEqual } from '~/lib/crypto';

/** Accounts on the public test-inbox domain are throwaway test users; they're deleted after this many days. */
export const TEST_ACCOUNT_DAYS = 7;

/**
 * GET /api/cron/cleanup: run daily by Vercel Cron (see vercel.json), which sends
 * `Authorization: Bearer $CRON_SECRET`. Deletes throwaway @inbox.test accounts (their app data cascades),
 * expired sessions and stale rate-limit windows.
 */
export const GET: APIRoute = async ({ request }) => {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  if (!secret || !safeEqual(given, secret)) return apiError(401, 'unauthorized', 'Cron secret required.');

  const db = await getDb();
  const users = await db.query(
    `DELETE FROM users WHERE email LIKE '%@inbox.test' AND created_at < now() - make_interval(days => $1) RETURNING id`,
    [TEST_ACCOUNT_DAYS],
  );
  const sessions = await db.query('DELETE FROM sessions WHERE expires_at < now() RETURNING id');
  const limits = await db.query(
    `DELETE FROM rate_limits WHERE window_start < now() - interval '1 day' RETURNING key`,
  );
  // Mail (including the public test inbox) and expired auth codes and links.
  const emails = await db.query(
    'DELETE FROM emails WHERE created_at < now() - make_interval(days => $1) RETURNING id',
    [TEST_ACCOUNT_DAYS],
  );
  await db.query('DELETE FROM auth_pending_logins WHERE expires_at < now()');
  await db.query(`DELETE FROM auth_email_codes WHERE expires_at < now() - interval '1 day'`);
  await db.query(`DELETE FROM auth_link_tokens WHERE expires_at < now() - interval '1 day'`);
  return json({
    deletedUsers: users.length,
    deletedSessions: sessions.length,
    deletedRateLimits: limits.length,
    deletedEmails: emails.length,
  });
};
