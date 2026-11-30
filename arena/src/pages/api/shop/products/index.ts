import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { listProducts, LOAD_MORE_DELAY_MS } from '~/apps/shop/server';
import { parseProductQuery } from '~/apps/shop/query';

/**
 * GET /api/shop/products?q&category&minPrice&maxPrice&inStock&sort&page&pageSize → { items, page, pageSize, total }
 * Public. Prices are in cents. When signed in, `stock` and `wishlisted` are the caller's own.
 */
export const GET: APIRoute = async ({ locals, url }) => {
  const parsed = parseProductQuery(url);
  if ('response' in parsed) return parsed.response;
  // Pages after the first are slowed down on purpose, so "Load more" has a visible loading state.
  if (parsed.query.page > 1) await new Promise((r) => setTimeout(r, LOAD_MORE_DELAY_MS));
  return json(await listProducts(parsed.query, locals.user?.id ?? null));
};
