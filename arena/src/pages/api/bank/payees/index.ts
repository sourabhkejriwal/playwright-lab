import type { APIRoute } from 'astro';
import { json, parseBody } from '~/lib/http';
import { addPayee, bankUser, listPayees, PayeeInput } from '~/apps/bank/server';

/** GET /api/bank/payees → { items: Payee[] } sorted by name. */
export const GET: APIRoute = async ({ locals }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  return json({ items: await listPayees(user.id) });
};

/** POST /api/bank/payees { name, accountNumber, routingCode, nickname? } → 201 Payee */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, PayeeInput);
  if ('response' in parsed) return parsed.response;
  const payee = await addPayee(user.id, parsed.data);
  if (payee instanceof Response) return payee;
  return json(payee, 201);
};
