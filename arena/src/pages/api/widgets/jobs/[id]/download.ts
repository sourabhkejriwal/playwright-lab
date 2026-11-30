import type { APIRoute } from 'astro';
import { apiError, notFound } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { attachment, findJob, ordersCsv } from '~/apps/widgets/server';

/** GET /api/widgets/jobs/{id}/download → the export as CSV once the job is done, 409 before. */
export const GET: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const job = await findJob(user.id, params.id ?? '');
  if (!job) return notFound('Job');
  if (job.status !== 'done') {
    return apiError(409, 'job_not_ready', `The export is still ${job.status} (${job.progress}%).`);
  }
  return attachment({
    filename: 'orders-export.csv',
    contentType: 'text/csv; charset=utf-8',
    body: ordersCsv(),
  });
};
