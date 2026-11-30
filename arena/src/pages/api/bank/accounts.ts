import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { bankUser, listAccounts } from '~/apps/bank/server';

/** GET /api/bank/accounts → { items: Account[] } */
export const GET: APIRoute = async ({ locals }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  return json({ items: await listAccounts(user.id) });
};
