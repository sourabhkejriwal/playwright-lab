import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { bankUser, parseQuery, queryTransactions, TransactionQuery } from '~/apps/bank/server';

/** GET /api/bank/transactions?type&q&from&to&sort&order&page&pageSize → { items, page, pageSize, total } */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const parsed = parseQuery(url, TransactionQuery);
  if ('response' in parsed) return parsed.response;
  return json(await queryTransactions(user.id, parsed.data));
};
