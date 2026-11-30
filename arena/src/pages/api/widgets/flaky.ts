import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { countFlakyCall, exchangeRates, flakyShouldFail } from '~/apps/widgets/server';
import { FLAKY_FAILURES } from '~/apps/widgets/limits';

const Query = z.object({ key: z.string().regex(/^[a-z0-9-]{1,40}$/) });

/**
 * GET /api/widgets/flaky?key=rates → 503 for the first two calls per key and user, then 200 with the data.
 * Pick a new key (or POST /api/widgets/reset) to start the count again.
 */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const query = Query.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) {
    return apiError(422, 'validation_failed', 'key must be 1–40 lowercase letters, digits or dashes.', {
      key: 'Use 1–40 characters: a–z, 0–9 and -.',
    });
  }
  const attempt = await countFlakyCall(user.id, query.data.key);
  if (flakyShouldFail(attempt)) {
    return apiError(
      503,
      'service_unavailable',
      `The rates service is warming up (attempt ${attempt} of ${FLAKY_FAILURES + 1}). Try again.`,
      undefined,
      { 'retry-after': '1' },
    );
  }
  return json({ key: query.data.key, attempt, ...exchangeRates });
};
