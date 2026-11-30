import type { ApiDocGroup } from '~/lib/registry';
import { MEMBERS, PRIORITIES, STATUSES } from './data';

const task = {
  id: 'tsk_Xb3kP0qLm2Vn8RtY',
  key: 'WEB-6',
  number: 6,
  title: 'Checkout button unresponsive on Safari',
  description: 'Tapping "Pay now" does nothing on Safari 18. No console errors.',
  status: 'in_progress',
  position: 1,
  priority: 'urgent',
  labels: ['bug'],
  assignee: 'priya',
  dueDate: '2026-12-01',
  commentCount: 2,
  version: 1,
  createdAt: '2026-11-24T09:00:00.000Z',
  updatedAt: '2026-11-24T09:00:00.000Z',
};

const created = {
  ...task,
  id: 'tsk_Q9wErT5yUi0oPa1S',
  key: 'WEB-13',
  number: 13,
  title: 'Add a changelog page',
  description: '',
  status: 'todo',
  position: 4,
  priority: 'medium',
  labels: ['docs'],
  assignee: null,
  dueDate: null,
  commentCount: 0,
};

const validation = { 422: 'Validation failed: `error.fields` names each invalid field.' };
const missing = { 404: 'No such task for this user (another user’s id is also 404).' };
const id = { id: 'Task id, e.g. `tsk_Xb3kP0qLm2Vn8RtY` (path).' };

export const apiDocs: ApiDocGroup = {
  id: 'board',
  title: 'Tasklane (task board)',
  description:
    'Tasks, comments and activity of the board at /apps/board. Each account has its own project, seeded with 12 ' +
    'tasks the first time it is used. Statuses: ' +
    STATUSES.map((s) => `\`${s}\``).join(', ') +
    '. Priorities: ' +
    PRIORITIES.map((p) => `\`${p}\``).join(', ') +
    '. Assignees are member ids: ' +
    MEMBERS.map((m) => `\`${m.id}\``).join(', ') +
    '.',
  order: 30,
  endpoints: [
    {
      method: 'GET',
      path: '/api/board/tasks',
      summary:
        'Lists tasks, filtered, sorted and paginated. The `X-Total-Count` header repeats `total`, and `Link` has `first`, `prev`, `next` and `last` page URLs.',
      params: {
        status: 'One of `todo`, `in_progress`, `review`, `done`.',
        label: 'Only tasks with this label, e.g. `bug`.',
        assignee: 'A member id, or `none` for unassigned tasks.',
        q: 'Case-insensitive text search in the key, title and description.',
        sort: '`created` (default), `due` or `priority`.',
        order:
          '`asc` or `desc`. Defaults: newest first for `created`, most urgent first for `priority`, soonest first for `due` (no due date last).',
        page: 'Page number, from 1 (default 1).',
        pageSize: 'Items per page, 1–50 (default 10).',
      },
      response: { items: [task], page: 1, pageSize: 10, total: 12 },
      statuses: { 200: 'The page of tasks.', 401: 'Not signed in.', ...validation },
    },
    {
      method: 'POST',
      path: '/api/board/tasks',
      summary:
        'Creates a task at the end of its column. Answers with a `Location` header and an `ETag`. Send an `Idempotency-Key` header to make retries safe: repeating the request with the same key returns the same task (with `Idempotent-Replayed: true`) instead of creating another.',
      body: { title: 'Add a changelog page', labels: ['docs'], priority: 'medium' },
      response: created,
      statuses: {
        201: 'Created (or replayed for a repeated Idempotency-Key).',
        400: 'Body is not JSON, or the Idempotency-Key is longer than 100 characters.',
        401: 'Not signed in.',
        409: '`idempotency_key_reused`: the key was used before with a different body.',
        ...validation,
      },
      params: {
        title: 'Required, 1–120 characters.',
        description: 'Optional, up to 2000 characters.',
        status: 'Optional, default `todo`.',
        priority: 'Optional, default `medium`.',
        labels: 'Optional array of up to 6 unique labels, 1–20 characters each (lowercased).',
        assignee: 'Optional member id, or null.',
        dueDate: 'Optional `YYYY-MM-DD`, or null.',
      },
    },
    {
      method: 'GET',
      path: '/api/board/tasks/{id}',
      summary:
        'One task, with an `ETag` header (`"v<version>"`). Send it back as `If-None-Match` to get a 304 when nothing changed.',
      params: id,
      response: task,
      statuses: { 200: 'The task.', 304: 'Not modified since that ETag.', 401: 'Not signed in.', ...missing },
    },
    {
      method: 'PATCH',
      path: '/api/board/tasks/{id}',
      summary:
        'Changes some fields. With an `If-Match: "v3"` header the change only happens if the task is still at that version; otherwise 412 and nothing changes. A new `status` moves the task to the end of that column.',
      params: { ...id, 'If-Match': 'Optional header: the ETag you last read.' },
      body: { title: 'Checkout button unresponsive on Safari 18', priority: 'high' },
      response: { ...task, title: 'Checkout button unresponsive on Safari 18', priority: 'high', version: 2 },
      statuses: {
        200: 'Updated; the new ETag is in the header.',
        401: 'Not signed in.',
        ...missing,
        412: '`precondition_failed`: the If-Match ETag is stale. The current ETag is in the response header.',
        ...validation,
      },
    },
    {
      method: 'PUT',
      path: '/api/board/tasks/{id}',
      summary:
        'Replaces every editable field: `title`, `description`, `status`, `priority`, `labels`, `assignee` and `dueDate` are all required (null where allowed). Honours `If-Match` like PATCH.',
      params: id,
      body: {
        title: 'Checkout button unresponsive on Safari',
        description: '',
        status: 'review',
        priority: 'high',
        labels: ['bug'],
        assignee: 'kenji',
        dueDate: null,
      },
      response: {
        ...task,
        status: 'review',
        position: 2,
        priority: 'high',
        assignee: 'kenji',
        dueDate: null,
        version: 2,
      },
      statuses: {
        200: 'Replaced.',
        401: 'Not signed in.',
        ...missing,
        412: 'Stale If-Match ETag.',
        ...validation,
      },
    },
    {
      method: 'DELETE',
      path: '/api/board/tasks/{id}',
      summary: 'Deletes a task. It can be brought back with POST /api/board/tasks/{id}/restore.',
      params: id,
      statuses: { 204: 'Deleted; no body.', 401: 'Not signed in.', ...missing },
    },
    {
      method: 'POST',
      path: '/api/board/tasks/{id}/restore',
      summary: 'Undoes a delete. The task goes back to its column, at its old position where possible.',
      params: id,
      response: task,
      statuses: { 200: 'Restored.', 401: 'Not signed in.', 404: 'No deleted task with this id.' },
    },
    {
      method: 'POST',
      path: '/api/board/tasks/{id}/move',
      summary:
        'Moves a task to a column and a 0-based position in it, shifting the other cards. A position past the end appends. This is what drag and drop calls.',
      params: id,
      body: { status: 'done', position: 0 },
      response: { ...task, status: 'done', position: 0, version: 2 },
      statuses: { 200: 'Moved.', 401: 'Not signed in.', ...missing, ...validation },
    },
    {
      method: 'GET',
      path: '/api/board/tasks/{id}/comments',
      summary: 'Comments on a task, oldest first.',
      params: id,
      response: {
        items: [
          {
            id: 'cmt_Lk2Jh3Gf4Ds5Aq6W',
            taskId: task.id,
            author: 'Priya Raman',
            body: 'Reproduced on Safari 18 with content blockers turned on.',
            createdAt: '2026-11-29T08:00:00.000Z',
          },
        ],
        total: 1,
      },
      statuses: { 200: 'The comments.', 401: 'Not signed in.', ...missing },
    },
    {
      method: 'POST',
      path: '/api/board/tasks/{id}/comments',
      summary: 'Adds a comment as the signed-in user. The task’s `commentCount` goes up by one.',
      params: id,
      body: { body: 'Fixed in the latest build.' },
      response: {
        id: 'cmt_Zx8Cv7Bn6Mm5Ll4K',
        taskId: task.id,
        author: 'Test User',
        body: 'Fixed in the latest build.',
        createdAt: '2026-11-30T10:00:00.000Z',
      },
      statuses: {
        201: 'Created.',
        401: 'Not signed in.',
        ...missing,
        422: 'Empty or longer than 1000 characters.',
      },
    },
    {
      method: 'GET',
      path: '/api/board/labels',
      summary:
        'Every label in use with how many tasks carry it: the four defaults first, then custom labels.',
      response: {
        items: [
          { name: 'bug', count: 3 },
          { name: 'feature', count: 4 },
          { name: 'chore', count: 3 },
          { name: 'docs', count: 3 },
        ],
      },
      statuses: { 200: 'The labels.', 401: 'Not signed in.' },
    },
    {
      method: 'GET',
      path: '/api/board/members',
      summary: 'The team a task can be assigned to.',
      response: { items: MEMBERS.slice(0, 2) },
      statuses: { 200: 'The members.', 401: 'Not signed in.' },
    },
    {
      method: 'GET',
      path: '/api/board/activity',
      summary:
        'The latest 15 events on the board, newest first. Deliberately slow (about 1.5 s), to practise waiting for responses.',
      response: {
        items: [
          {
            id: 'act_Pq1Wo2Ei3Ru4Ty5U',
            actor: 'Kenji Mori',
            message: 'commented on WEB-6',
            taskId: task.id,
            createdAt: '2026-11-30T08:00:00.000Z',
          },
        ],
      },
      statuses: { 200: 'The events.', 401: 'Not signed in.' },
    },
    {
      method: 'GET',
      path: '/api/board/limited',
      summary:
        'A rate-limited endpoint: 5 requests per 10 seconds per user. Every response has `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` (seconds); a 429 also has `retry-after`.',
      response: { ok: true, remaining: 4 },
      statuses: {
        200: 'Allowed.',
        401: 'Not signed in.',
        429: '`rate_limited`: wait `retry-after` seconds.',
      },
    },
    {
      method: 'POST',
      path: '/api/board/reset',
      summary: 'Deletes all your tasks, comments and activity and seeds the starting board again.',
      response: { ok: true },
      statuses: { 200: 'Reset.', 401: 'Not signed in.' },
    },
  ],
};
