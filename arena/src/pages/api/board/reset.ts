import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { resetBoard } from '~/apps/board/server';

/** POST /api/board/reset → { ok: true }. Wipes the caller's board and seeds the starting data again. */
export const POST: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await resetBoard(user.id);
  return json({ ok: true });
};
