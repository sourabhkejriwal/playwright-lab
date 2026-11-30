import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { resetWidgets } from '~/apps/widgets/server';

/** POST /api/widgets/reset → 200 { ok: true }: forgets your uploads, flaky-call counters and export jobs. */
export const POST: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await resetWidgets(user.id);
  return json({ ok: true });
};
