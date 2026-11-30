import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json, parseBody } from '~/lib/http';
import { confirmPassword, requireSessionUser } from '~/lib/auth/account';
import { generateRecoveryCodes } from '~/lib/auth/recovery';

const Body = z.object({ password: z.string().min(1, 'Enter your password.') });

/**
 * POST /api/account/recovery-codes { password } → 200 { recoveryCodes }: 10 new codes, shown once.
 * The previous codes stop working. 409 mfa_not_enabled without two-factor.
 */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  if (!user.totpEnabled && !user.emailOtpEnabled) {
    return apiError(409, 'mfa_not_enabled', 'Turn on two-factor authentication first.');
  }
  const wrong = await confirmPassword(user.id, parsed.data.password);
  if (wrong) return wrong;
  return json({ recoveryCodes: await generateRecoveryCodes(user.id) });
};
