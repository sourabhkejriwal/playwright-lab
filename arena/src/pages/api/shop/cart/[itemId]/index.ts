import type { APIRoute } from 'astro';
import { json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { ensureShopUser, handle, removeCartItem, updateCartItem } from '~/apps/shop/server';
import { CartUpdate } from '~/apps/shop/schemas';

/** PATCH /api/shop/cart/{itemId} { quantity } → the cart */
export const PATCH: APIRoute = async ({ locals, params, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, CartUpdate);
  if ('response' in parsed) return parsed.response;
  return handle(async () => {
    await ensureShopUser(user);
    return json(await updateCartItem(user.id, params.itemId ?? '', parsed.data.quantity));
  });
};

/** DELETE /api/shop/cart/{itemId} → the cart. The line can be restored for a minute (POST …/restore). */
export const DELETE: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  return handle(async () => {
    await ensureShopUser(user);
    return json(await removeCartItem(user.id, params.itemId ?? ''));
  });
};
