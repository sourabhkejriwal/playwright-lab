import type { APIRoute } from 'astro';
import { apiError, notFound, parseBody } from '~/lib/http';
import { boardUser, taskResponse } from '~/apps/board/http';
import {
  deleteTask,
  etagOf,
  ifMatchOk,
  getTask,
  PatchTaskBody,
  PutTaskBody,
  updateTask,
  type UpdateResult,
} from '~/apps/board/server';

function conditional(result: UpdateResult): Response {
  if ('missing' in result) return notFound('Task');
  if ('stale' in result) {
    return apiError(
      412,
      'precondition_failed',
      'The task changed since you read it. GET it again for the current ETag, then retry.',
      undefined,
      { etag: etagOf(result.stale) },
    );
  }
  return taskResponse(result.task);
}

/** GET /api/board/tasks/{id} → task, with an `ETag`. Answers 304 to a matching `If-None-Match`. */
export const GET: APIRoute = async ({ locals, params, request }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const task = await getTask(user.id, params.id ?? '');
  if (!task) return notFound('Task');
  // If-None-Match uses weak comparison (RFC 9110), so `W/"v1"` from a compressing proxy still matches.
  const inm = request.headers.get('if-none-match');
  if (inm && ifMatchOk(inm, task)) {
    return new Response(null, { status: 304, headers: { etag: etagOf(task) } });
  }
  return taskResponse(task);
};

/** PATCH /api/board/tasks/{id} → task. Partial update; `If-Match` makes it conditional (412 when stale). */
export const PATCH: APIRoute = async ({ locals, params, request }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, PatchTaskBody);
  if ('response' in parsed) return parsed.response;
  return conditional(
    await updateTask(user.id, user.name, params.id ?? '', parsed.data, request.headers.get('if-match')),
  );
};

/** PUT /api/board/tasks/{id} → task. Replaces every editable field; `If-Match` works as for PATCH. */
export const PUT: APIRoute = async ({ locals, params, request }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, PutTaskBody);
  if ('response' in parsed) return parsed.response;
  return conditional(
    await updateTask(user.id, user.name, params.id ?? '', parsed.data, request.headers.get('if-match')),
  );
};

/** DELETE /api/board/tasks/{id} → 204. The task can come back with POST …/restore. */
export const DELETE: APIRoute = async ({ locals, params }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  if (!(await deleteTask(user.id, user.name, params.id ?? ''))) return notFound('Task');
  return new Response(null, { status: 204 });
};
