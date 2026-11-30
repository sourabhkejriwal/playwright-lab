import type { APIRoute } from 'astro';
import { bankUser, parseQuery, TransactionQuery, transactionsCsv } from '~/apps/bank/server';

/** GET /api/bank/transactions.csv?type&q&from&to&sort&order → every matching transaction as a CSV download. */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const parsed = parseQuery(url, TransactionQuery);
  if ('response' in parsed) return parsed.response;
  const csv = await transactionsCsv(user.id, parsed.data);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="tidepool-transactions-${day}.csv"`,
      'cache-control': 'no-store',
    },
  });
};
