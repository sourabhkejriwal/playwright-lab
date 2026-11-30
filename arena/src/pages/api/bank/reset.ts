import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { resetBank } from '~/apps/bank/server';

/** POST /api/bank/reset → 200 { ok: true }: wipes the caller's bank data and seeds the defaults again. */
export const POST: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await resetBank(user);
  return json({ ok: true });
};
