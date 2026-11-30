import type { APIRoute } from 'astro';
import { notFound } from '~/lib/http';
import { boardUser, taskResponse } from '~/apps/board/http';
import { restoreTask } from '~/apps/board/server';

/** POST /api/board/tasks/{id}/restore → task. Undoes a DELETE: the task returns to its old place. */
export const POST: APIRoute = async ({ locals, params }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const task = await restoreTask(user.id, user.name, params.id ?? '');
  return task ? taskResponse(task) : notFound('Deleted task');
};
