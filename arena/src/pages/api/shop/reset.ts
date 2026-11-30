import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { resetShop } from '~/apps/shop/server';

/** POST /api/shop/reset → { ok: true }. Wipes the caller's cart, wishlist, orders, reviews and stock holds, then re-seeds. */
export const POST: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await resetShop(user);
  return json({ ok: true });
};
