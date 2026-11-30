import type { APIRoute } from 'astro';
import { json, notFound } from '~/lib/http';
import { getProduct } from '~/apps/shop/server';

/** GET /api/shop/products/{id} → the product with its details and reviews. Public. */
export const GET: APIRoute = async ({ locals, params }) => {
  const product = await getProduct(params.id ?? '', locals.user?.id ?? null);
  return product ? json(product) : notFound('Product');
};
