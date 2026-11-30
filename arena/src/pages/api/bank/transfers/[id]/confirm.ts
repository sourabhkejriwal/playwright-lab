import type { APIRoute } from 'astro';
import { z } from 'zod';
import { json, parseBody } from '~/lib/http';
import { bankUser, confirmTransfer } from '~/apps/bank/server';

const Body = z.object({
  code: z
    .string({ error: 'Enter the 6-digit security code.' })
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit security code.'),
});

/** POST /api/bank/transfers/{id}/confirm { code } → 200 { status: 'completed', transfer, account } */
export const POST: APIRoute = async ({ locals, request, params }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  const result = await confirmTransfer(user.id, params.id ?? '', parsed.data.code);
  if (result instanceof Response) return result;
  return json(result);
};
