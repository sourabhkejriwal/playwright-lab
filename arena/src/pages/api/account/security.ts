import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { securityStatus } from '~/lib/auth/account';

/** GET /api/account/security → 200 { emailVerified, totpEnabled, emailOtpEnabled, recoveryCodesRemaining }. */
export const GET: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  return json(await securityStatus(user));
};
