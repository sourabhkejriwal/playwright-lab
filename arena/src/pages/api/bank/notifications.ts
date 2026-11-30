import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { bankUser, listNotifications } from '~/apps/bank/server';

/** GET /api/bank/notifications → { items }: messages delivered to the customer's simulated phone. */
export const GET: APIRoute = async ({ locals }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  return json({ items: await listNotifications(user.id) });
};
