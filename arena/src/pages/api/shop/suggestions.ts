import type { APIRoute } from 'astro';
import { apiError, json } from '~/lib/http';
import { suggestions } from '~/apps/shop/server';

/** GET /api/shop/suggestions?q=trek → { suggestions: [{ id, name, category }] } (at most 6). Public. */
export const GET: APIRoute = async ({ url }) => {
  const q = url.searchParams.get('q') ?? '';
  if (q.length > 100) {
    return apiError(422, 'validation_failed', 'The query is too long.', { q: 'At most 100 characters' });
  }
  return json({ suggestions: q.trim().length < 2 ? [] : await suggestions(q) });
};
