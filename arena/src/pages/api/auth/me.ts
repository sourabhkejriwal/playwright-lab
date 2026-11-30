import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';

/** GET /api/auth/me → 200 { user, authVia } or 401. */
export const GET: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  return json({ user, authVia: locals.authVia });
};
