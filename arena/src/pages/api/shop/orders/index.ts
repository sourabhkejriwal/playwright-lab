import type { APIRoute } from 'astro';
import { json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { ensureShopUser, handle, listOrders, placeOrder } from '~/apps/shop/server';
import { parsePageQuery } from '~/apps/shop/query';
import { OrderBody } from '~/apps/shop/schemas';

/** GET /api/shop/orders?page&pageSize → { items, page, pageSize, total }, newest first. */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const paging = parsePageQuery(url);
  if ('response' in paging) return paging.response;
  await ensureShopUser(user);
  return json(await listOrders(user.id, paging.page, paging.pageSize));
};

/** POST /api/shop/orders { shipping, delivery, paymentToken } → 201 order. Orders the whole cart, atomically. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, OrderBody);
  if ('response' in parsed) return parsed.response;
  return handle(async () => {
    await ensureShopUser(user);
    return json(await placeOrder(user.id, parsed.data), 201);
  });
};
