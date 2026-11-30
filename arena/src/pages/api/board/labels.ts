import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { boardUser } from '~/apps/board/http';
import { labelSummary } from '~/apps/board/server';

/** GET /api/board/labels → { items: [{ name, count }] }: the four default labels, then any custom ones. */
export const GET: APIRoute = async ({ locals }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  return json({ items: await labelSummary(user.id) });
};
