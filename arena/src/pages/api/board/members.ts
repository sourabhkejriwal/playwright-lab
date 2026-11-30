import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { boardUser } from '~/apps/board/http';
import { MEMBERS } from '~/apps/board/data';

/** GET /api/board/members → { items: [{ id, name }] }: who a task can be assigned to. */
export const GET: APIRoute = async ({ locals }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  return json({ items: MEMBERS });
};
