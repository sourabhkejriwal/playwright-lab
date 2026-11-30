import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { ensureShopUser, handle, removeFromWishlist } from '~/apps/shop/server';

/** DELETE /api/shop/wishlist/{productId} → { productId, wishlisted: false }, or 404 if it wasn't saved. */
export const DELETE: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  return handle(async () => {
    await ensureShopUser(user);
    await removeFromWishlist(user.id, params.productId ?? '');
    return json({ productId: params.productId, wishlisted: false });
  });
};
