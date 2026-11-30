import type { APIRoute } from 'astro';
import { json, notFound } from '~/lib/http';
import { bankUser, deletePayee } from '~/apps/bank/server';

/** DELETE /api/bank/payees/{id} → 200 { id, deleted: true } */
export const DELETE: APIRoute = async ({ locals, params }) => {
  const user = await bankUser(locals);
  if (user instanceof Response) return user;
  const id = params.id ?? '';
  if (!(await deletePayee(user.id, id))) return notFound('Payee');
  return json({ id, deleted: true });
};
