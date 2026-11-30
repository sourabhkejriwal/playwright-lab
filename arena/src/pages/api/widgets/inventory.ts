import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { inventory } from '~/apps/widgets/server';

const Query = z.object({ delayMs: z.coerce.number().int().min(0).max(5000).default(1500) });

/** GET /api/widgets/inventory?delayMs=1500 → { items } after a fixed delay, for practising spinners. */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const query = Query.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) return apiError(422, 'validation_failed', 'delayMs must be an integer from 0 to 5000.');
  await new Promise((resolve) => setTimeout(resolve, query.data.delayMs));
  return json({ items: inventory });
};
