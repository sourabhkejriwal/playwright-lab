import type { APIRoute } from 'astro';
import { json, notFound } from '~/lib/http';
import { bankUser, getStatement } from '~/apps/bank/server';

/** GET /api/bank/statements/{id} → { statement, transactions } */
export const GET: APIRoute = async ({ locals, params }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const result = await getStatement(user.id, params.id ?? '');
  if (!result) return notFound('Statement');
  return json(result);
};
