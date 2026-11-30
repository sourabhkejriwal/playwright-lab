import type { APIRoute } from 'astro';
import { notFound, parseBody } from '~/lib/http';
import { boardUser, taskResponse } from '~/apps/board/http';
import { MoveTaskBody, moveTask } from '~/apps/board/server';

/**
 * POST /api/board/tasks/{id}/move { status, position } → task.
 * `position` is the 0-based index in the target column; a value past the end appends.
 */
export const POST: APIRoute = async ({ locals, params, request }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, MoveTaskBody);
  if ('response' in parsed) return parsed.response;
  const task = await moveTask(user.id, user.name, params.id ?? '', parsed.data.status, parsed.data.position);
  return task ? taskResponse(task) : notFound('Task');
};
