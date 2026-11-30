import type { User } from '~/lib/auth/users';
import { requireUser } from '~/lib/auth/guard';
import { json } from '~/lib/http';
import type { Task } from './data';
import { ensureBoard, etagOf } from './server';

/** requireUser() plus lazy seeding: the signed-in user with a board, or a 401 Response. */
export async function boardUser(locals: App.Locals): Promise<User | Response> {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await ensureBoard(user.id);
  return user;
}

/** A task response carrying its ETag. */
export function taskResponse(task: Task, status = 200, headers: Record<string, string> = {}): Response {
  return json(task, { status, headers: { etag: etagOf(task), ...headers } });
}

/** RFC 8288 `Link` header for a paginated collection (first, prev, next, last). */
export function paginationLinks(url: URL, page: number, pageSize: number, total: number): string {
  const last = Math.max(1, Math.ceil(total / pageSize));
  const at = (p: number) => {
    const u = new URL(url);
    u.searchParams.set('page', String(p));
    u.searchParams.set('pageSize', String(pageSize));
    return `<${u.pathname}${u.search}>`;
  };
  const links = [`${at(1)}; rel="first"`];
  if (page > 1) links.push(`${at(Math.min(page - 1, last))}; rel="prev"`);
  if (page < last) links.push(`${at(page + 1)}; rel="next"`);
  links.push(`${at(last)}; rel="last"`);
  return links.join(', ');
}
