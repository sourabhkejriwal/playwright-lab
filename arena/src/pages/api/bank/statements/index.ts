import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { bankUser, listStatements } from '~/apps/bank/server';

/** GET /api/bank/statements → { items: Statement[] }, newest month first. */
export const GET: APIRoute = async ({ locals }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  return json({ items: await listStatements(user.id) });
};
