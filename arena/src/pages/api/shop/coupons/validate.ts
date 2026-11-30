import type { APIRoute } from 'astro';
import { apiError, json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { checkCoupon } from '~/apps/shop/pricing';
import { CouponBody } from '~/apps/shop/schemas';

/** POST /api/shop/coupons/validate { code } → { valid: true, coupon } or 422. Checks only; applies nothing. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, CouponBody);
  if ('response' in parsed) return parsed.response;
  const check = checkCoupon(parsed.data.code);
  if (!check.ok) return apiError(422, check.code, check.message, { code: check.message });
  return json({ valid: true, coupon: check.coupon });
};
