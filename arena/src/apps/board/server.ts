/**
 * Tasklane's server logic, shared by the board page and the /api/board/* handlers.
 * Every query is scoped to the caller's user id; another user's task is simply "not found".
 */
import { z } from 'zod';
import { getDb, type Db } from '~/lib/db';
import { newId, sha256 } from '~/lib/crypto';
import { apiError } from '~/lib/http';
import {
  DEFAULT_LABELS,
  MEMBERS,
  PRIORITIES,
  PROJECT,
  STATUSES,
  STATUS_LABELS,
  type Activity,
  type Comment,
  type LabelSummary,
  type Priority,
  type Status,
  type Task,
} from './data';

// ---------------------------------------------------------------------------------------------- validation

const memberIds = MEMBERS.map((m) => m.id) as [string, ...string[]];

const titleField = z
  .string({ error: 'Enter a title.' })
  .trim()
  .min(1, 'Enter a title.')
  .max(120, 'Title must be at most 120 characters.');
const descriptionField = z
  .string({ error: 'Description must be text.' })
  .max(2000, 'Description must be at most 2000 characters.');
const statusField = z.enum(STATUSES, { error: `Status must be one of: ${STATUSES.join(', ')}.` });
const priorityField = z.enum(PRIORITIES, { error: `Priority must be one of: ${PRIORITIES.join(', ')}.` });
const labelsField = z
  .array(
    z
      .string({ error: 'Each label must be text.' })
      .trim()
      .toLowerCase()
      .min(1, 'Labels cannot be empty.')
      .max(20, 'Labels must be at most 20 characters.'),
    { error: 'Labels must be an array of strings.' },
  )
  .max(6, 'A task can have at most 6 labels.')
  .refine((labels) => new Set(labels).size === labels.length, 'Labels must be unique.');
const assigneeField = z
  .enum(memberIds, { error: `Assignee must be a member id (${memberIds.join(', ')}) or null.` })
  .nullable();
const dueDateField = z
  .string({ error: 'Due date must be a YYYY-MM-DD string or null.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must look like 2026-12-31.')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
  }, 'Due date is not a real calendar date.')
  .nullable();

export const CreateTaskBody = z.object({
  title: titleField,
  description: descriptionField.default(''),
  status: statusField.default('todo'),
  priority: priorityField.default('medium'),
  labels: labelsField.default([]),
  assignee: assigneeField.default(null),
  dueDate: dueDateField.default(null),
});
export type CreateTaskInput = z.infer<typeof CreateTaskBody>;

export const PatchTaskBody = z
  .object({
    title: titleField.optional(),
    description: descriptionField.optional(),
    status: statusField.optional(),
    priority: priorityField.optional(),
    labels: labelsField.optional(),
    assignee: assigneeField.optional(),
    dueDate: dueDateField.optional(),
  })
  .refine((b) => Object.values(b).some((v) => v !== undefined), 'Send at least one field to change.');
export type PatchTaskInput = z.infer<typeof PatchTaskBody>;

/** PUT replaces every editable field, so all of them are required (null where allowed). */
export const PutTaskBody = z.object({
  title: titleField,
  description: descriptionField,
  status: statusField,
  priority: priorityField,
  labels: labelsField,
  assignee: assigneeField,
  dueDate: dueDateField,
});

export const MoveTaskBody = z.object({
  status: statusField,
  position: z
    .number({ error: 'Position must be a whole number.' })
    .int('Position must be a whole number.')
    .min(0, 'Position cannot be negative.'),
});

export const CommentBody = z.object({
  body: z
    .string({ error: 'Write a comment.' })
    .trim()
    .min(1, 'Write a comment.')
    .max(1000, 'Comments must be at most 1000 characters.'),
});

export const SORTS = ['created', 'due', 'priority'] as const;

export const ListQuery = z.object({
  status: statusField.optional(),
  label: z.string().trim().toLowerCase().min(1).max(20).optional(),
  assignee: z.enum([...memberIds, 'none'], { error: 'Assignee must be a member id or `none`.' }).optional(),
  q: z.string().trim().max(100, 'Search text must be at most 100 characters.').optional(),
  sort: z.enum(SORTS, { error: `Sort must be one of: ${SORTS.join(', ')}.` }).default('created'),
  order: z.enum(['asc', 'desc'], { error: 'Order must be asc or desc.' }).optional(),
  page: z.coerce
    .number({ error: 'Page must be a number.' })
    .int('Page must be a whole number.')
    .min(1, 'Page starts at 1.')
    .default(1),
  pageSize: z.coerce
    .number({ error: 'Page size must be a number.' })
    .int('Page size must be a whole number.')
    .min(1, 'Page size must be at least 1.')
    .max(50, 'Page size must be at most 50.')
    .default(10),
});
export type ListFilters = z.infer<typeof ListQuery>;

/** Validates query parameters like parseBody validates bodies: the data, or a 422 Response. */
export function parseQuery<S extends z.ZodType>(
  url: URL,
  schema: S,
): { data: z.infer<S> } | { response: Response } {
  const raw: Record<string, string> = {};
  for (const [k, v] of url.searchParams) if (v !== '') raw[k] = v;
  const result = schema.safeParse(raw);
  if (result.success) return { data: result.data };
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message;
  return { response: apiError(422, 'validation_failed', 'Some query parameters are invalid.', fields) };
}

// ---------------------------------------------------------------------------------------------- etags

export const etagOf = (task: Pick<Task, 'version'>): string => `"v${task.version}"`;

/** True when an If-Match header (a list of ETags, or `*`) matches the task's current ETag. */
export function ifMatchOk(header: string, task: Pick<Task, 'version'>): boolean {
  const current = etagOf(task);
  return header
    .split(',')
    .map((s) => s.trim().replace(/^W\//, ''))
    .some((tag) => tag === '*' || tag === current);
}

// ---------------------------------------------------------------------------------------------- rows

interface TaskRow {
  id: string;
  number: number;
  title: string;
  description: string;
  status: Status;
  position: number;
  priority: Priority;
  labels: string[];
  assignee: string | null;
  due_date: string | null;
  version: number;
  created_at: Date;
  updated_at: Date;
  comment_count: number;
}

const TASK_COLUMNS = `t.id, t.number, t.title, t.description, t.status, t.position, t.priority, t.labels, t.assignee,
  t.due_date, t.version, t.created_at, t.updated_at,
  (SELECT count(*)::int FROM board_comments c WHERE c.task_id = t.id) AS comment_count`;

const iso = (d: Date | string): string => new Date(d).toISOString();

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    key: `${PROJECT.key}-${row.number}`,
    number: row.number,
    title: row.title,
    description: row.description,
    status: row.status,
    position: row.position,
    priority: row.priority,
    labels: row.labels ?? [],
    assignee: row.assignee,
    dueDate: row.due_date,
    commentCount: Number(row.comment_count ?? 0),
    version: row.version,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

// ---------------------------------------------------------------------------------------------- seed

interface SeedTask {
  title: string;
  status: Status;
  priority: Priority;
  labels: string[];
  assignee: string | null;
  /** Days from the seed date, or null for no due date. */
  due: number | null;
  description: string;
}

/** The starting board. Order inside each status is the column order. Numbers follow array order. */
const SEED_TASKS: SeedTask[] = [
  {
    title: 'Write onboarding checklist copy',
    status: 'todo',
    priority: 'low',
    labels: ['docs'],
    assignee: 'noor',
    due: 12,
    description: 'Five short steps for the first-run checklist. Keep each under 60 characters.',
  },
  {
    title: 'Fix password reset link expiring early',
    status: 'todo',
    priority: 'urgent',
    labels: ['bug'],
    assignee: 'kenji',
    due: 2,
    description: 'Links expire after 10 minutes instead of 60. Check the token TTL in the auth service.',
  },
  {
    title: 'Add dark mode toggle to settings',
    status: 'todo',
    priority: 'medium',
    labels: ['feature'],
    assignee: null,
    due: 20,
    description: 'Respect the system preference by default, and remember an explicit choice.',
  },
  {
    title: 'Upgrade build tooling to the latest major',
    status: 'todo',
    priority: 'low',
    labels: ['chore'],
    assignee: 'tomas',
    due: null,
    description: 'Read the migration guide first; the config format changed.',
  },
  {
    title: 'Redesign pricing page hero',
    status: 'in_progress',
    priority: 'high',
    labels: ['feature'],
    assignee: 'ava',
    due: 5,
    description: 'New headline, plan comparison above the fold, and a single primary call to action.',
  },
  {
    title: 'Checkout button unresponsive on Safari',
    status: 'in_progress',
    priority: 'urgent',
    labels: ['bug'],
    assignee: 'priya',
    due: 1,
    description: 'Tapping "Pay now" does nothing on Safari 18. No console errors.',
  },
  {
    title: 'Document the public REST API',
    status: 'in_progress',
    priority: 'medium',
    labels: ['docs', 'feature'],
    assignee: 'noor',
    due: 9,
    description: 'One page per resource, with request and response examples.',
  },
  {
    title: 'Migrate image uploads to the CDN',
    status: 'review',
    priority: 'high',
    labels: ['chore'],
    assignee: 'kenji',
    due: 3,
    description: 'Serve resized variants from the CDN and keep the originals in cold storage.',
  },
  {
    title: 'Search results ignore accents',
    status: 'review',
    priority: 'medium',
    labels: ['bug'],
    assignee: 'priya',
    due: 6,
    description: 'Searching for "creme" should also find "crème".',
  },
  {
    title: 'Set up error monitoring alerts',
    status: 'done',
    priority: 'medium',
    labels: ['chore'],
    assignee: 'tomas',
    due: -2,
    description: 'Page the on-call person when the error rate doubles within five minutes.',
  },
  {
    title: 'Newsletter signup form',
    status: 'done',
    priority: 'low',
    labels: ['feature'],
    assignee: 'ava',
    due: -5,
    description: 'Double opt-in, with a confirmation page.',
  },
  {
    title: 'Release notes for version 2.3',
    status: 'done',
    priority: 'low',
    labels: ['docs'],
    assignee: null,
    due: -1,
    description: 'Highlights first, then fixes, then known issues.',
  },
];

/** Comments by task number. */
const SEED_COMMENTS: { task: number; author: string; body: string }[] = [
  {
    task: 5,
    author: 'Ava Lindqvist',
    body: 'First draft is in the design file. Feedback welcome before Thursday.',
  },
  { task: 6, author: 'Priya Raman', body: 'Reproduced on Safari 18 with content blockers turned on.' },
  {
    task: 6,
    author: 'Kenji Mori',
    body: 'The click handler is attached before hydration finishes. Patch incoming.',
  },
];

/** Activity by task number, oldest first; hours before the seed time. */
const SEED_ACTIVITY: { task: number; actor: string; message: string; hoursAgo: number }[] = [
  { task: 11, actor: 'Ava Lindqvist', message: 'moved WEB-11 to Done', hoursAgo: 50 },
  { task: 10, actor: 'Tomas Reyes', message: 'moved WEB-10 to Done', hoursAgo: 30 },
  { task: 8, actor: 'Kenji Mori', message: 'moved WEB-8 to Review', hoursAgo: 20 },
  { task: 5, actor: 'Ava Lindqvist', message: 'commented on WEB-5', hoursAgo: 8 },
  { task: 6, actor: 'Priya Raman', message: 'commented on WEB-6', hoursAgo: 4 },
  { task: 6, actor: 'Kenji Mori', message: 'commented on WEB-6', hoursAgo: 2 },
];

function dayFromNow(days: number): string {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seed(db: Db, userId: string): Promise<void> {
  const now = Date.now();
  const ids = new Map<number, string>();
  const positions = new Map<Status, number>();
  for (const [i, t] of SEED_TASKS.entries()) {
    const number = i + 1;
    const id = newId('tsk');
    ids.set(number, id);
    const position = positions.get(t.status) ?? 0;
    positions.set(t.status, position + 1);
    // Creation times a day apart keep `sort=created` deterministic.
    const created = new Date(now - (SEED_TASKS.length - i) * 3_600_000 * 24);
    await db.query(
      `INSERT INTO board_tasks (id, user_id, number, title, description, status, position, priority, labels,
         assignee, due_date, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $12)`,
      [
        id,
        userId,
        number,
        t.title,
        t.description,
        t.status,
        position,
        t.priority,
        JSON.stringify(t.labels),
        t.assignee,
        t.due === null ? null : dayFromNow(t.due),
        created,
      ],
    );
  }
  for (const [i, c] of SEED_COMMENTS.entries()) {
    await db.query(
      'INSERT INTO board_comments (id, user_id, task_id, author, body, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
      [newId('cmt'), userId, ids.get(c.task), c.author, c.body, new Date(now - (10 - i) * 3_600_000)],
    );
  }
  for (const a of SEED_ACTIVITY) {
    await db.query(
      'INSERT INTO board_activity (id, user_id, actor, message, task_id, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
      [newId('act'), userId, a.actor, a.message, ids.get(a.task), new Date(now - a.hoursAgo * 3_600_000)],
    );
  }
}

/** Seeds the caller's board on first use. Safe to call on every request. */
export async function ensureBoard(userId: string): Promise<void> {
  const db = await getDb();
  const existing = await db.one('SELECT id FROM board_projects WHERE user_id = $1', [userId]);
  if (existing) return;
  await db.tx(async (tx) => {
    // The unique user_id makes concurrent first visits seed only once.
    const created = await tx.one(
      `INSERT INTO board_projects (id, user_id, name, key, next_number) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO NOTHING RETURNING id`,
      [newId('prj'), userId, PROJECT.name, PROJECT.key, SEED_TASKS.length + 1],
    );
    if (created) await seed(tx, userId);
  });
}

/** Wipes the caller's board (tasks, comments, activity, idempotency keys) and seeds it again. */
export async function resetBoard(userId: string): Promise<void> {
  const db = await getDb();
  await db.tx(async (tx) => {
    await tx.query('DELETE FROM board_activity WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM board_idempotency_keys WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM board_comments WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM board_tasks WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM board_projects WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM rate_limits WHERE key = $1', [limitedKey(userId)]);
    await tx.query(
      'INSERT INTO board_projects (id, user_id, name, key, next_number) VALUES ($1, $2, $3, $4, $5)',
      [newId('prj'), userId, PROJECT.name, PROJECT.key, SEED_TASKS.length + 1],
    );
    await seed(tx, userId);
  });
}

/** The rate-limit bucket of GET /api/board/limited. */
export const limitedKey = (userId: string): string => `board-limited:${userId}`;

// ---------------------------------------------------------------------------------------------- reads

const STATUS_ORDER = `CASE t.status WHEN 'todo' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'review' THEN 2 ELSE 3 END`;
const PRIORITY_RANK = `CASE t.priority WHEN 'urgent' THEN 3 WHEN 'high' THEN 2 WHEN 'medium' THEN 1 ELSE 0 END`;

/** Every live task in board order (column, then position). Used by the board page. */
export async function boardTasks(userId: string): Promise<Task[]> {
  const db = await getDb();
  const rows = await db.query<TaskRow>(
    `SELECT ${TASK_COLUMNS} FROM board_tasks t WHERE t.user_id = $1 AND t.deleted_at IS NULL
     ORDER BY ${STATUS_ORDER}, t.position, t.number`,
    [userId],
  );
  return rows.map(toTask);
}

const likeEscape = (s: string): string => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Filtered, sorted, paginated tasks for GET /api/board/tasks. */
export async function listTasks(userId: string, f: ListFilters): Promise<{ items: Task[]; total: number }> {
  const db = await getDb();
  const where = ['t.user_id = $1', 't.deleted_at IS NULL'];
  const params: unknown[] = [userId];
  const add = (sql: (n: string) => string, value: unknown) => {
    params.push(value);
    where.push(sql(`$${params.length}`));
  };
  if (f.status) add((n) => `t.status = ${n}`, f.status);
  if (f.label) add((n) => `t.labels @> ${n}::jsonb`, JSON.stringify([f.label]));
  if (f.assignee === 'none') where.push('t.assignee IS NULL');
  else if (f.assignee) add((n) => `t.assignee = ${n}`, f.assignee);
  if (f.q) {
    add(
      (n) => `(t.title ILIKE ${n} OR t.description ILIKE ${n} OR ('${PROJECT.key}-' || t.number) ILIKE ${n})`,
      `%${likeEscape(f.q)}%`,
    );
  }
  const order = (f.order ?? (f.sort === 'due' ? 'asc' : 'desc')).toUpperCase();
  const orderBy = {
    created: `t.created_at ${order}, t.number ${order}`,
    due: `t.due_date ${order} NULLS LAST, t.number ASC`,
    priority: `${PRIORITY_RANK} ${order}, t.number ASC`,
  }[f.sort];

  const total = await db.one<{ n: number }>(
    `SELECT count(*)::int AS n FROM board_tasks t WHERE ${where.join(' AND ')}`,
    params,
  );
  const rows = await db.query<TaskRow>(
    `SELECT ${TASK_COLUMNS} FROM board_tasks t WHERE ${where.join(' AND ')} ORDER BY ${orderBy}
     LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`,
    params,
  );
  return { items: rows.map(toTask), total: Number(total?.n ?? 0) };
}

export async function getTask(userId: string, id: string, db?: Db): Promise<Task | undefined> {
  const d = db ?? (await getDb());
  const row = await d.one<TaskRow>(
    `SELECT ${TASK_COLUMNS} FROM board_tasks t WHERE t.user_id = $1 AND t.id = $2 AND t.deleted_at IS NULL`,
    [userId, id],
  );
  return row ? toTask(row) : undefined;
}

export async function labelSummary(userId: string): Promise<LabelSummary[]> {
  const db = await getDb();
  const rows = await db.query<{ name: string; count: number }>(
    `SELECT l.name, count(*)::int AS count
     FROM board_tasks t, jsonb_array_elements_text(t.labels) AS l(name)
     WHERE t.user_id = $1 AND t.deleted_at IS NULL GROUP BY l.name`,
    [userId],
  );
  const counts = new Map(rows.map((r) => [r.name, Number(r.count)]));
  const custom = [...counts.keys()].filter((n) => !(DEFAULT_LABELS as readonly string[]).includes(n)).sort();
  return [...DEFAULT_LABELS, ...custom].map((name) => ({ name, count: counts.get(name) ?? 0 }));
}

export async function listComments(userId: string, taskId: string): Promise<Comment[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: string;
    task_id: string;
    author: string;
    body: string;
    created_at: Date;
  }>(
    'SELECT id, task_id, author, body, created_at FROM board_comments WHERE user_id = $1 AND task_id = $2 ORDER BY created_at, id',
    [userId, taskId],
  );
  return rows.map((r) => ({
    id: r.id,
    taskId: r.task_id,
    author: r.author,
    body: r.body,
    createdAt: iso(r.created_at),
  }));
}

export async function listActivity(userId: string, limit = 15): Promise<Activity[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: string;
    actor: string;
    message: string;
    task_id: string | null;
    created_at: Date;
  }>(
    `SELECT id, actor, message, task_id, created_at FROM board_activity WHERE user_id = $1
     ORDER BY created_at DESC, id DESC LIMIT ${limit}`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    actor: r.actor,
    message: r.message,
    taskId: r.task_id,
    createdAt: iso(r.created_at),
  }));
}

// ---------------------------------------------------------------------------------------------- writes

async function log(
  db: Db,
  userId: string,
  actor: string,
  message: string,
  taskId: string | null,
): Promise<void> {
  // clock_timestamp() rather than now(): several entries written in one transaction still sort in order.
  await db.query(
    'INSERT INTO board_activity (id, user_id, actor, message, task_id, created_at) VALUES ($1, $2, $3, $4, $5, clock_timestamp())',
    [newId('act'), userId, actor, message, taskId],
  );
}

const keyOf = (number: number): string => `${PROJECT.key}-${number}`;

async function columnCount(db: Db, userId: string, status: Status, exceptId?: string): Promise<number> {
  const row = await db.one<{ n: number }>(
    `SELECT count(*)::int AS n FROM board_tasks WHERE user_id = $1 AND status = $2 AND deleted_at IS NULL
     AND id <> $3`,
    [userId, status, exceptId ?? ''],
  );
  return Number(row?.n ?? 0);
}

/** Closes the gap a task leaves at `position` in `status`. */
async function closeGap(
  db: Db,
  userId: string,
  status: Status,
  position: number,
  exceptId: string,
): Promise<void> {
  await db.query(
    `UPDATE board_tasks SET position = position - 1 WHERE user_id = $1 AND status = $2 AND deleted_at IS NULL
     AND position > $3 AND id <> $4`,
    [userId, status, position, exceptId],
  );
}

/** Opens a gap at `position` in `status`. */
async function openGap(
  db: Db,
  userId: string,
  status: Status,
  position: number,
  exceptId: string,
): Promise<void> {
  await db.query(
    `UPDATE board_tasks SET position = position + 1 WHERE user_id = $1 AND status = $2 AND deleted_at IS NULL
     AND position >= $3 AND id <> $4`,
    [userId, status, position, exceptId],
  );
}

export type CreateResult = { task: Task; replayed: boolean } | { conflict: true };

/**
 * Creates a task at the end of its column. With an idempotency key, a repeat of the same request returns the
 * task the first one made; the same key with a different body is a conflict.
 */
export async function createTask(
  userId: string,
  actor: string,
  input: CreateTaskInput,
  idempotencyKey?: string,
): Promise<CreateResult> {
  await ensureBoard(userId);
  const db = await getDb();
  const bodyHash = sha256(JSON.stringify(input));
  return db.tx(async (tx) => {
    if (idempotencyKey) {
      const seen = await tx.one<{ body_hash: string; task_id: string }>(
        'SELECT body_hash, task_id FROM board_idempotency_keys WHERE user_id = $1 AND key = $2',
        [userId, idempotencyKey],
      );
      if (seen) {
        if (seen.body_hash !== bodyHash) return { conflict: true as const };
        const task = await tx.one<TaskRow>(
          `SELECT ${TASK_COLUMNS} FROM board_tasks t WHERE t.user_id = $1 AND t.id = $2`,
          [userId, seen.task_id],
        );
        if (task) return { task: toTask(task), replayed: true };
      }
    }
    const project = await tx.one<{ number: number }>(
      'UPDATE board_projects SET next_number = next_number + 1 WHERE user_id = $1 RETURNING next_number - 1 AS number',
      [userId],
    );
    const number = Number(project!.number);
    const id = newId('tsk');
    const position = await columnCount(tx, userId, input.status);
    await tx.query(
      `INSERT INTO board_tasks (id, user_id, number, title, description, status, position, priority, labels,
         assignee, due_date) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)`,
      [
        id,
        userId,
        number,
        input.title,
        input.description,
        input.status,
        position,
        input.priority,
        JSON.stringify(input.labels),
        input.assignee,
        input.dueDate,
      ],
    );
    if (idempotencyKey) {
      await tx.query(
        `INSERT INTO board_idempotency_keys (user_id, key, body_hash, task_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, key) DO NOTHING`,
        [userId, idempotencyKey, bodyHash, id],
      );
    }
    await log(tx, userId, actor, `created ${keyOf(number)} “${input.title}”`, id);
    return { task: (await getTask(userId, id, tx))!, replayed: false };
  });
}

export type UpdateResult = { task: Task } | { missing: true } | { stale: Task };

/**
 * Applies a partial change. `ifMatch` (an If-Match header) makes it conditional: a stale ETag changes nothing.
 * A new status moves the task to the end of that column.
 */
export async function updateTask(
  userId: string,
  actor: string,
  id: string,
  patch: PatchTaskInput,
  ifMatch: string | null,
): Promise<UpdateResult> {
  const db = await getDb();
  return db.tx(async (tx) => {
    const current = await getTask(userId, id, tx);
    if (!current) return { missing: true as const };
    if (ifMatch !== null && !ifMatchOk(ifMatch, current)) return { stale: current };

    const next = {
      title: patch.title ?? current.title,
      description: patch.description ?? current.description,
      status: patch.status ?? current.status,
      priority: patch.priority ?? current.priority,
      labels: patch.labels ?? current.labels,
      assignee: patch.assignee === undefined ? current.assignee : patch.assignee,
      dueDate: patch.dueDate === undefined ? current.dueDate : patch.dueDate,
    };
    let position = current.position;
    if (next.status !== current.status) {
      await closeGap(tx, userId, current.status, current.position, id);
      position = await columnCount(tx, userId, next.status, id);
    }
    await tx.query(
      `UPDATE board_tasks SET title = $3, description = $4, status = $5, position = $6, priority = $7,
         labels = $8::jsonb, assignee = $9, due_date = $10, version = version + 1, updated_at = now()
       WHERE user_id = $1 AND id = $2`,
      [
        userId,
        id,
        next.title,
        next.description,
        next.status,
        position,
        next.priority,
        JSON.stringify(next.labels),
        next.assignee,
        next.dueDate,
      ],
    );
    const key = keyOf(current.number);
    if (next.title !== current.title) await log(tx, userId, actor, `renamed ${key} to “${next.title}”`, id);
    if (next.status !== current.status) {
      await log(tx, userId, actor, `moved ${key} to ${STATUS_LABELS[next.status]}`, id);
    }
    const other = (['description', 'priority', 'labels', 'assignee', 'dueDate'] as const).some(
      (f) => JSON.stringify(next[f]) !== JSON.stringify(current[f]),
    );
    if (other) await log(tx, userId, actor, `updated ${key}`, id);
    return { task: (await getTask(userId, id, tx))! };
  });
}

/** Moves a task to `position` (0-based, clamped) in `status`, shifting its neighbours. */
export async function moveTask(
  userId: string,
  actor: string,
  id: string,
  status: Status,
  requested: number,
): Promise<Task | undefined> {
  const db = await getDb();
  return db.tx(async (tx) => {
    const current = await getTask(userId, id, tx);
    if (!current) return undefined;
    const position = Math.min(requested, await columnCount(tx, userId, status, id));
    if (status === current.status && position === current.position) return current;

    await closeGap(tx, userId, current.status, current.position, id);
    await openGap(tx, userId, status, position, id);
    await tx.query(
      `UPDATE board_tasks SET status = $3, position = $4, version = version + 1, updated_at = now()
       WHERE user_id = $1 AND id = $2`,
      [userId, id, status, position],
    );
    const key = keyOf(current.number);
    await log(
      tx,
      userId,
      actor,
      status === current.status
        ? `reordered ${key} in ${STATUS_LABELS[status]}`
        : `moved ${key} to ${STATUS_LABELS[status]}`,
      id,
    );
    return getTask(userId, id, tx);
  });
}

/** Soft-deletes a task, so it can be restored. Returns false when there is no such live task. */
export async function deleteTask(userId: string, actor: string, id: string): Promise<boolean> {
  const db = await getDb();
  return db.tx(async (tx) => {
    const current = await getTask(userId, id, tx);
    if (!current) return false;
    await tx.query('UPDATE board_tasks SET deleted_at = now() WHERE user_id = $1 AND id = $2', [userId, id]);
    await closeGap(tx, userId, current.status, current.position, id);
    await log(tx, userId, actor, `deleted ${keyOf(current.number)} “${current.title}”`, id);
    return true;
  });
}

/** Brings a deleted task back where it was. */
export async function restoreTask(userId: string, actor: string, id: string): Promise<Task | undefined> {
  const db = await getDb();
  return db.tx(async (tx) => {
    const row = await tx.one<{ number: number; status: Status; position: number }>(
      'SELECT number, status, position FROM board_tasks WHERE user_id = $1 AND id = $2 AND deleted_at IS NOT NULL',
      [userId, id],
    );
    if (!row) return undefined;
    const position = Math.min(row.position, await columnCount(tx, userId, row.status, id));
    await openGap(tx, userId, row.status, position, id);
    await tx.query(
      `UPDATE board_tasks SET deleted_at = NULL, position = $3, version = version + 1, updated_at = now()
       WHERE user_id = $1 AND id = $2`,
      [userId, id, position],
    );
    await log(tx, userId, actor, `restored ${keyOf(row.number)}`, id);
    return getTask(userId, id, tx);
  });
}

export async function addComment(userId: string, author: string, task: Task, body: string): Promise<Comment> {
  const db = await getDb();
  return db.tx(async (tx) => {
    const id = newId('cmt');
    const row = await tx.one<{ created_at: Date }>(
      'INSERT INTO board_comments (id, user_id, task_id, author, body) VALUES ($1, $2, $3, $4, $5) RETURNING created_at',
      [id, userId, task.id, author, body],
    );
    await log(tx, userId, author, `commented on ${task.key}`, task.id);
    return { id, taskId: task.id, author, body, createdAt: iso(row!.created_at) };
  });
}
