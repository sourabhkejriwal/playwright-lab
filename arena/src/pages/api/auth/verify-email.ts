import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json, parseBody } from '~/lib/http';
import { verifyEmailToken } from '~/lib/auth/verify-email';

const Body = z.object({ token: z.string().trim().min(1, 'The link is missing its token.').max(200) });

/** POST /api/auth/verify-email { token } → 200 { ok: true, email }, or 400 invalid_token. No session needed. */
export const POST: APIRoute = async ({ request }) => {
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  const email = await verifyEmailToken(parsed.data.token);
  if (!email)
    return apiError(400, 'invalid_token', 'This verification link is invalid, expired or already used.');
  return json({ ok: true, email });
};
