import type { APIRoute } from 'astro';
import { json, notFound } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { revokeApiToken } from '~/lib/auth/api-tokens';

/** DELETE /api/tokens/{id} → 200 { ok: true }. 404 for an unknown id or someone else's token. */
export const DELETE: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  if (!(await revokeApiToken(user.id, params.id ?? ''))) return notFound('Token');
  return json({ ok: true });
};
