import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { boardUser } from '~/apps/board/http';
import { listActivity } from '~/apps/board/server';

/** How long the feed deliberately takes, so tests must wait for it properly. */
const DELAY_MS = 1500;

/** GET /api/board/activity → { items }, newest first (the latest 15). Deliberately slow: about 1.5 s. */
export const GET: APIRoute = async ({ locals }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const [items] = await Promise.all([listActivity(user.id), new Promise((r) => setTimeout(r, DELAY_MS))]);
  return json({ items });
};
