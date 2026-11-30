import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { ensureShopUser, handle, restoreCartItem } from '~/apps/shop/server';

/** POST /api/shop/cart/{itemId}/restore → the cart, with the removed line back (the "Undo" button). */
export const POST: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  return handle(async () => {
    await ensureShopUser(user);
    return json(await restoreCartItem(user.id, params.itemId ?? ''));
  });
};
