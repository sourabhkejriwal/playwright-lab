import type { APIRoute } from 'astro';
import { z } from 'zod';
import { json, parseBody } from '~/lib/http';
import { bankUser, createTransfer, listTransfers, parseQuery, TransferInput } from '~/apps/bank/server';

const ListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});

/** GET /api/bank/transfers?page&pageSize → { items, page, pageSize, total }, newest first. */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const parsed = parseQuery(url, ListQuery);
  if ('response' in parsed) return parsed.response;
  return json(await listTransfers(user.id, parsed.data.page, parsed.data.pageSize));
};

/**
 * POST /api/bank/transfers { fromAccountId, payeeId, amountCents, note? }
 * → 201 { status: 'completed', transfer, account }, or for more than $1,000
 * → 202 { status: 'code_required', transferId, codeExpiresAt, sentTo } (then POST transfers/{id}/confirm).
 */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, TransferInput);
  if ('response' in parsed) return parsed.response;
  const result = await createTransfer(user.id, parsed.data);
  if (result instanceof Response) return result;
  return json(result, result.status === 'completed' ? 201 : 202);
};
