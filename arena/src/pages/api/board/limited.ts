import type { APIRoute } from 'astro';
import { apiError, json } from '~/lib/http';
import { boardUser } from '~/apps/board/http';
import { limitedKey } from '~/apps/board/server';
import { rateLimit } from '~/lib/ratelimit';

const LIMIT = 5;
const WINDOW_SECONDS = 10;

/**
 * GET /api/board/limited → { ok, remaining }. A practice target for rate limiting: 5 requests per 10 s per
 * user, then 429 with `retry-after` until the window resets. Every answer carries `X-RateLimit-*` headers.
 */
export const GET: APIRoute = async ({ locals }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const limit = await rateLimit(limitedKey(user.id), LIMIT, WINDOW_SECONDS);
  const headers = {
    'x-ratelimit-limit': String(LIMIT),
    'x-ratelimit-remaining': String(limit.remaining),
    'x-ratelimit-reset': String(limit.retryAfter),
  };
  if (!limit.ok) {
    return apiError(
      429,
      'rate_limited',
      `Too many requests: ${LIMIT} per ${WINDOW_SECONDS} seconds. Retry after ${limit.retryAfter} s.`,
      undefined,
      { ...headers, 'retry-after': String(limit.retryAfter) },
    );
  }
  return json({ ok: true, remaining: limit.remaining }, { headers });
};
