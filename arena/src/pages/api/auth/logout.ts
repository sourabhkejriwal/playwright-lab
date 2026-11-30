import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { endSession } from '~/lib/auth/session';

/** POST /api/auth/logout → 200 { ok: true }. A form post (no JS) is redirected to /login. */
export const POST: APIRoute = async ({ cookies, request, redirect }) => {
  await endSession(cookies);
  if ((request.headers.get('content-type') ?? '').includes('form'))
    return redirect('/login?signedOut=1', 303);
  return json({ ok: true });
};
