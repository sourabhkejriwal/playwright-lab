import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { bankUser, listCards } from '~/apps/bank/server';

/** GET /api/bank/cards → { items: Card[] } */
export const GET: APIRoute = async ({ locals }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  return json({ items: await listCards(user.id) });
};
