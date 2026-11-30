import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { currentSessionId, endOtherSessions, requireSessionUser } from '~/lib/auth/account';

/** POST /api/account/sessions/revoke-others → 200 { ended }. Signs out every other session of this account. */
export const POST: APIRoute = async ({ locals, cookies }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  return json({ ended: await endOtherSessions(user.id, await currentSessionId(cookies)) });
};
