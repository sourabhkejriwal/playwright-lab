import type { APIRoute } from 'astro';
import { json, notFound } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { ensureShopUser, getOrder } from '~/apps/shop/server';

/** GET /api/shop/orders/{id} → the order. `id` is the order id (ord_…) or its number (NP-123456). */
export const GET: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await ensureShopUser(user);
  const order = await getOrder(user.id, params.id ?? '');
  return order ? json(order) : notFound('Order');
};
