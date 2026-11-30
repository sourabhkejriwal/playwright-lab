import type { APIRoute } from 'astro';
import { json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { addReview, ensureShopUser, handle } from '~/apps/shop/server';
import { ReviewBody } from '~/apps/shop/schemas';

/** POST /api/shop/products/{id}/reviews { rating, body } → 201 review. One review per product per account. */
export const POST: APIRoute = async ({ locals, params, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, ReviewBody);
  if ('response' in parsed) return parsed.response;
  return handle(async () => {
    await ensureShopUser(user);
    return json(await addReview(user, params.id ?? '', parsed.data), 201);
  });
};
