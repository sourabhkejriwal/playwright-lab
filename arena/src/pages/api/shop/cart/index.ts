import type { APIRoute } from 'astro';
import { json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { addToCart, clearCart, ensureShopUser, getCart, handle } from '~/apps/shop/server';
import { CartAdd } from '~/apps/shop/schemas';

/** GET /api/shop/cart → { items, count, coupon, totals } */
export const GET: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await ensureShopUser(user);
  return json(await getCart(user.id));
};

/** POST /api/shop/cart { productId, size?, color?, quantity } → 201 { itemId, cart }. Same variant: quantities merge. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, CartAdd);
  if ('response' in parsed) return parsed.response;
  return handle(async () => {
    await ensureShopUser(user);
    return json(await addToCart(user.id, parsed.data), 201);
  });
};

/** DELETE /api/shop/cart → the empty cart (also removes the coupon). */
export const DELETE: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await ensureShopUser(user);
  return json(await clearCart(user.id));
};
