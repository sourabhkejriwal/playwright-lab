import type { APIRoute } from 'astro';
import { json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { applyCoupon, ensureShopUser, handle, removeCoupon } from '~/apps/shop/server';
import { CouponBody } from '~/apps/shop/schemas';

/** POST /api/shop/cart/coupon { code } → the cart with the coupon applied, or 422 coupon_invalid / coupon_expired. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, CouponBody);
  if ('response' in parsed) return parsed.response;
  return handle(async () => {
    await ensureShopUser(user);
    return json(await applyCoupon(user.id, parsed.data.code));
  });
};

/** DELETE /api/shop/cart/coupon → the cart without a coupon. */
export const DELETE: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await ensureShopUser(user);
  return json(await removeCoupon(user.id));
};
