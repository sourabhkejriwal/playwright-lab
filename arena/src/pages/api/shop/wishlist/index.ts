import type { APIRoute } from 'astro';
import { json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { addToWishlist, ensureShopUser, handle, listWishlist } from '~/apps/shop/server';
import { WishlistAdd } from '~/apps/shop/schemas';

/** GET /api/shop/wishlist → { items, page, pageSize, total }, most recently saved first (one page holds them all). */
export const GET: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await ensureShopUser(user);
  const items = await listWishlist(user.id);
  return json({ items, page: 1, pageSize: Math.max(items.length, 1), total: items.length });
};

/** POST /api/shop/wishlist { productId } → 201 { productId, wishlisted: true }. Saving twice is fine. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, WishlistAdd);
  if ('response' in parsed) return parsed.response;
  return handle(async () => {
    await ensureShopUser(user);
    await addToWishlist(user.id, parsed.data.productId);
    return json({ productId: parsed.data.productId, wishlisted: true }, 201);
  });
};
