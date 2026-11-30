import type { APIRoute } from 'astro';
import { json, notFound, parseBody } from '~/lib/http';
import { boardUser } from '~/apps/board/http';
import { addComment, CommentBody, getTask, listComments } from '~/apps/board/server';

/** GET /api/board/tasks/{id}/comments → { items, total }, oldest first. */
export const GET: APIRoute = async ({ locals, params }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const task = await getTask(user.id, params.id ?? '');
  if (!task) return notFound('Task');
  const items = await listComments(user.id, task.id);
  return json({ items, total: items.length });
};

/** POST /api/board/tasks/{id}/comments { body } → 201 comment. The author is the signed-in user. */
export const POST: APIRoute = async ({ locals, params, request }) => {
  const user = await boardUser(locals);
  if (user instanceof Response) return user;
  const task = await getTask(user.id, params.id ?? '');
  if (!task) return notFound('Task');
  const parsed = await parseBody(request, CommentBody);
  if ('response' in parsed) return parsed.response;
  return json(await addComment(user.id, user.name, task, parsed.data.body), 201);
};
