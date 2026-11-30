import { getDb } from './db';

/**
 * Fixed-window rate limit stored in Postgres, so it holds across serverless instances.
 * Returns whether the call is allowed and how many seconds until the window resets.
 */
export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<{ ok: boolean; remaining: number; retryAfter: number }> {
  const db = await getDb();
  const row = await db.one<{ count: number; window_start: Date }>(
    `INSERT INTO rate_limits (key, count, window_start) VALUES ($1, 1, now())
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => $2) THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => $2) THEN now() ELSE rate_limits.window_start END
     RETURNING count, window_start`,
    [key, windowSeconds],
  );
  const count = row?.count ?? 1;
  const started = row ? new Date(row.window_start).getTime() : Date.now();
  const retryAfter = Math.max(1, Math.ceil((started + windowSeconds * 1000 - Date.now()) / 1000));
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfter };
}
