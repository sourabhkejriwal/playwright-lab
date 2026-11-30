import type { APIRoute } from 'astro';
import { z } from 'zod';
import { json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { getDb } from '~/lib/db';
import { newId } from '~/lib/crypto';
import { findJob } from '~/apps/widgets/server';

const Body = z.object({ dataset: z.enum(['orders']).default('orders') });

/** POST /api/widgets/jobs { dataset: 'orders' } → 201 job (status queued). Poll GET /api/widgets/jobs/{id}. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  const db = await getDb();
  const id = newId('job');
  await db.query('INSERT INTO widgets_jobs (id, user_id, dataset) VALUES ($1, $2, $3)', [
    id,
    user.id,
    parsed.data.dataset,
  ]);
  return json(await findJob(user.id, id), 201);
};
