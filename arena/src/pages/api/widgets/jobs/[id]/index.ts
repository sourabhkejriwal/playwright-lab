import type { APIRoute } from 'astro';
import { json, notFound } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { findJob } from '~/apps/widgets/server';

/** GET /api/widgets/jobs/{id} → { id, status: queued|running|done, progress, downloadUrl }. */
export const GET: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const job = await findJob(user.id, params.id ?? '');
  return job ? json(job) : notFound('Job');
};
