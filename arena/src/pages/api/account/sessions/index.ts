import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { currentSessionId, listSessions, requireSessionUser } from '~/lib/auth/account';

/** GET /api/account/sessions → 200 { items: [{ id, userAgent, createdAt, expiresAt, current }] }. */
export const GET: APIRoute = async ({ locals, cookies }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  return json({ items: await listSessions(user.id, await currentSessionId(cookies)) });
};
