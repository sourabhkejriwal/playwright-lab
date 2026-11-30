import type { APIRoute } from 'astro';
import { json, notFound, parseBody } from '~/lib/http';
import { bankUser, CardPatch, updateCard } from '~/apps/bank/server';

/** PATCH /api/bank/cards/{id} { frozen?, spendingLimitCents? } → 200 Card */
export const PATCH: APIRoute = async ({ locals, request, params }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, CardPatch);
  if ('response' in parsed) return parsed.response;
  const card = await updateCard(user.id, params.id ?? '', parsed.data);
  if (!card) return notFound('Card');
  return json(card);
};
