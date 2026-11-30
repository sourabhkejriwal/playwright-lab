import type { APIRoute } from 'astro';
import { apiError, json, parseBody } from '~/lib/http';
import { boardUser, paginationLinks, taskResponse } from '~/apps/board/http';
import { CreateTaskBody, createTask, listTasks, ListQuery, parseQuery } from '~/apps/board/server';

/**
 * GET /api/board/tasks?status&label&assignee&q&sort&order&page&pageSize
 * → { items, page, pageSize, total }, with `X-Total-Count` and `Link` headers.
 */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const parsed = parseQuery(url, ListQuery);
  if ('response' in parsed) return parsed.response;
  const { page, pageSize } = parsed.data;
  const { items, total } = await listTasks(user.id, parsed.data);
  return json(
    { items, page, pageSize, total },
    { headers: { 'x-total-count': String(total), link: paginationLinks(url, page, pageSize, total) } },
  );
};

/** POST /api/board/tasks → 201 task, with `Location` and `ETag`. Honours an `Idempotency-Key` header. */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const key = request.headers.get('idempotency-key')?.trim() || undefined;
  if (key !== undefined && key.length > 100) {
    return apiError(
      400,
      'invalid_idempotency_key',
      'The Idempotency-Key header must be at most 100 characters.',
    );
  }
  const parsed = await parseBody(request, CreateTaskBody);
  if ('response' in parsed) return parsed.response;

  const result = await createTask(user.id, user.name, parsed.data, key);
  if ('conflict' in result) {
    return apiError(
      409,
      'idempotency_key_reused',
      'This Idempotency-Key was already used with a different request body.',
    );
  }
  return taskResponse(result.task, 201, {
    location: `/api/board/tasks/${result.task.id}`,
    ...(result.replayed ? { 'idempotent-replayed': 'true' } : {}),
  });
};
