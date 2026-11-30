import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { DEFAULT_LABELS, MEMBERS, PROJECT, STATUSES, STATUS_LABELS, type Status, type Task } from '../data';
import { ActivityFeed } from './ActivityFeed';
import { ApiError, call, tasksUrl } from './client';
import { NewTaskDialog } from './NewTaskDialog';
import { TaskCard } from './TaskCard';
import { TaskDrawer } from './TaskDrawer';

export interface Filters {
  label: string;
  assignee: string;
  q: string;
}

interface Props {
  initialTasks: Task[];
  initialFilters: Filters;
  /** A task key from `?task=WEB-3`: its drawer opens on load. */
  initialTask: string;
}

type Sync = 'idle' | 'saving' | 'saved' | 'error';
type DropTarget = { status: Status; beforeId: string | null };
interface Toast {
  id: number;
  message: string;
  undo?: Task;
}

const SYNC_TEXT: Record<Sync, string> = {
  idle: 'Up to date',
  saving: 'Saving…',
  saved: 'All changes saved',
  error: 'Not saved',
};
const TOAST_MS = 5000;
const DRAG_THRESHOLD = 5;

/** The tasks of one column in order. */
const columnOf = (list: Task[], status: Status): Task[] =>
  list.filter((t) => t.status === status).sort((a, b) => a.position - b.position);

/** Moves a task to `position` in `status` locally, renumbering both columns like the server does. */
function applyMove(list: Task[], id: string, status: Status, position: number): Task[] {
  const moving = list.find((t) => t.id === id);
  if (!moving) return list;
  const others = list.filter((t) => t.id !== id);
  const target = columnOf(others, status);
  target.splice(Math.min(position, target.length), 0, { ...moving, status });
  const renumbered = new Map<string, Task>();
  target.forEach((t, i) => renumbered.set(t.id, { ...t, position: i }));
  if (moving.status !== status)
    columnOf(others, moving.status).forEach((t, i) => renumbered.set(t.id, { ...t, position: i }));
  return list.map((t) => renumbered.get(t.id) ?? t);
}

function matches(task: Task, f: Filters): boolean {
  if (f.label && !task.labels.includes(f.label)) return false;
  if (f.assignee === 'none' ? task.assignee !== null : f.assignee && task.assignee !== f.assignee)
    return false;
  const q = f.q.trim().toLowerCase();
  return !q || `${task.key} ${task.title} ${task.description}`.toLowerCase().includes(q);
}

export default function Board({ initialTasks, initialFilters, initialTask }: Props) {
  const [ready, setReady] = useState(false);
  const [today, setToday] = useState<string | null>(null);
  const [tasks, setTasks] = useState(initialTasks);
  const [filters, setFilters] = useState(initialFilters);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(
    () => initialTasks.find((t) => t.key.toLowerCase() === initialTask.toLowerCase())?.id ?? null,
  );
  const [sync, setSync] = useState<Sync>('idle');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [activityKey, setActivityKey] = useState(0);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; target: DropTarget | null } | null>(
    null,
  );
  const [focusId, setFocusId] = useState<string | null>(null);
  const pending = useRef(0);
  const failed = useRef(false);
  const newTaskButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // The board renders only in the browser, so a test's first look at a card means the board is interactive.
    setReady(true);
    setToday(new Date().toISOString().slice(0, 10));
  }, []);

  // Filters and the open task live in the query string, so any board state can be linked to (or page.goto'd).
  const openTask = tasks.find((t) => t.id === openId) ?? null;
  useEffect(() => {
    if (!ready) return;
    const params = new URLSearchParams();
    if (filters.label) params.set('label', filters.label);
    if (filters.assignee) params.set('assignee', filters.assignee);
    if (filters.q.trim()) params.set('q', filters.q.trim());
    if (openTask) params.set('task', openTask.key);
    const search = params.toString();
    const next = `${window.location.pathname}${search ? `?${search}` : ''}`;
    if (next !== `${window.location.pathname}${window.location.search}`)
      window.history.replaceState(null, '', next);
  }, [ready, filters, openTask]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast((t) => (t?.id === toast.id ? null : t)), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!focusId) return;
    document.querySelector<HTMLElement>(`[data-task-id="${focusId}"] [data-menu-button]`)?.focus();
    setFocusId(null);
  }, [focusId, tasks]);

  const setSaving = useCallback((saving: boolean) => {
    pending.current += saving ? 1 : -1;
    if (saving) {
      failed.current = false;
      setSync('saving');
    } else if (pending.current === 0) {
      setSync(failed.current ? 'error' : 'saved');
      if (!failed.current) setActivityKey((k) => k + 1);
    }
  }, []);

  /** Runs a save: optimistic state first, then the API; on failure the snapshot comes back. */
  async function save<T>(
    request: () => Promise<T>,
    snapshot: Task[],
    what: string,
  ): Promise<{ value: T } | null> {
    setSaving(true);
    setError(null);
    try {
      return { value: await request() };
    } catch (e) {
      failed.current = true;
      setTasks(snapshot);
      setError(`Could not ${what}: ${e instanceof ApiError ? e.message : 'the server did not answer.'}`);
      return null;
    } finally {
      setSaving(false);
    }
  }

  const replace = (task: Task) =>
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, ...task } : t)));

  async function moveTo(task: Task, status: Status, position: number) {
    const snapshot = tasks;
    const next = applyMove(tasks, task.id, status, position);
    const moved = next.find((t) => t.id === task.id)!;
    if (moved.status === task.status && moved.position === task.position) return;
    setTasks(next);
    const saved = await save(
      () => call<Task>(tasksUrl(task.id, '/move'), { body: { status, position: moved.position } }),
      snapshot,
      `move ${task.key}`,
    );
    if (saved) replace(saved.value);
  }

  async function rename(task: Task, title: string) {
    const snapshot = tasks;
    replace({ ...task, title });
    const saved = await save(
      () => call<Task>(tasksUrl(task.id), { method: 'PATCH', body: { title } }),
      snapshot,
      `rename ${task.key}`,
    );
    if (saved) replace(saved.value);
  }

  async function remove(task: Task) {
    const snapshot = tasks;
    const others = tasks.filter((t) => t.id !== task.id);
    const column = new Map(columnOf(others, task.status).map((t, i) => [t.id, i]));
    setTasks(others.map((t) => (column.has(t.id) ? { ...t, position: column.get(t.id)! } : t)));
    if (openId === task.id) setOpenId(null);
    const done = await save(
      () => call<void>(tasksUrl(task.id), { method: 'DELETE' }),
      snapshot,
      `delete ${task.key}`,
    );
    if (done) setToast({ id: Date.now(), message: `Deleted ${task.key}.`, undo: task });
  }

  async function undoDelete(task: Task) {
    setToast(null);
    const snapshot = tasks;
    const result = await save(
      () => call<Task>(tasksUrl(task.id, '/restore'), { method: 'POST' }),
      snapshot,
      'undo',
    );
    if (!result) return;
    const restored = result.value;
    setTasks((list) => {
      const shifted = list.map((t) =>
        t.status === restored.status && t.position >= restored.position
          ? { ...t, position: t.position + 1 }
          : t,
      );
      return [...shifted, restored];
    });
    setToast({ id: Date.now(), message: `Restored ${restored.key}.` });
  }

  function moveBy(task: Task, delta: -1 | 1) {
    const visible = columnOf(tasks, task.status).filter((t) => matches(t, filters));
    const neighbour = visible[visible.findIndex((t) => t.id === task.id) + delta];
    if (!neighbour) return;
    const others = columnOf(tasks, task.status).filter((t) => t.id !== task.id);
    const at = others.findIndex((t) => t.id === neighbour.id);
    void moveTo(task, task.status, delta < 0 ? at : at + 1);
    setFocusId(task.id);
  }

  // ------------------------------------------------------------------------------------ drag and drop
  // Pointer events rather than the HTML5 drag API: they work the same for Playwright's dragTo(), for
  // mouse.down()/move()/up(), and for a real mouse. Touch users get the card menu's "Move to…" items.
  const latest = useRef({ tasks, moveTo });
  latest.current = { tasks, moveTo };
  const pointer = useRef<{
    id: string;
    x: number;
    y: number;
    active: boolean;
    target: DropTarget | null;
  } | null>(null);

  function dropTargetAt(x: number, y: number, draggedId: string): DropTarget | null {
    const column = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-column]');
    if (!column) return null;
    const cards = [...column.querySelectorAll<HTMLElement>('[data-task-id]')].filter(
      (el) => el.dataset.taskId !== draggedId,
    );
    const before = cards.find((el) => {
      const r = el.getBoundingClientRect();
      return y < r.top + r.height / 2;
    });
    return { status: column.dataset.column as Status, beforeId: before?.dataset.taskId ?? null };
  }

  const endDrag = useRef<(commit: boolean) => void>(() => {});
  const onWindowMove = useRef((event: PointerEvent) => {
    const p = pointer.current;
    if (!p) return;
    if (!p.active) {
      if (Math.hypot(event.clientX - p.x, event.clientY - p.y) < DRAG_THRESHOLD) return;
      p.active = true;
      window.getSelection()?.removeAllRanges();
      document.body.style.userSelect = 'none';
    }
    p.target = dropTargetAt(event.clientX, event.clientY, p.id);
    setDrag({ id: p.id, x: event.clientX, y: event.clientY, target: p.target });
  });
  const onWindowUp = useRef(() => endDrag.current(true));
  const onWindowCancel = useRef(() => endDrag.current(false));

  endDrag.current = (commit: boolean) => {
    const p = pointer.current;
    pointer.current = null;
    window.removeEventListener('pointermove', onWindowMove.current);
    window.removeEventListener('pointerup', onWindowUp.current);
    window.removeEventListener('pointercancel', onWindowCancel.current);
    setDrag(null);
    if (!p?.active) return;
    document.body.style.userSelect = '';
    // The click that follows a drag must not open or press whatever is under the pointer.
    const swallow = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    if (!commit || !p.target) return;
    const { tasks: list, moveTo: move } = latest.current;
    const task = list.find((t) => t.id === p.id);
    if (!task) return;
    const others = columnOf(list, p.target.status).filter((t) => t.id !== p.id);
    const at = p.target.beforeId ? others.findIndex((t) => t.id === p.target!.beforeId) : -1;
    void move(task, p.target.status, at === -1 ? others.length : at);
  };

  function onCardPointerDown(event: ReactPointerEvent<HTMLElement>, task: Task) {
    if (event.button !== 0 || !event.isPrimary || pointer.current) return;
    if ((event.target as HTMLElement).closest('input, textarea, select, [role="menu"]')) return;
    pointer.current = { id: task.id, x: event.clientX, y: event.clientY, active: false, target: null };
    window.addEventListener('pointermove', onWindowMove.current);
    window.addEventListener('pointerup', onWindowUp.current);
    window.addEventListener('pointercancel', onWindowCancel.current);
  }

  // ------------------------------------------------------------------------------------ render

  const visible = tasks.filter((t) => matches(t, filters));
  const labelOptions = useMemo(() => {
    const custom = new Set(tasks.flatMap((t) => t.labels));
    if (filters.label) custom.add(filters.label);
    for (const l of DEFAULT_LABELS) custom.delete(l);
    return [...DEFAULT_LABELS, ...[...custom].sort()];
  }, [tasks, filters.label]);
  const filtered = !!(filters.label || filters.assignee || filters.q.trim());
  const draggedTask = drag ? tasks.find((t) => t.id === drag.id) : undefined;

  if (!ready) {
    return (
      <p aria-busy="true" className="py-16 text-center text-sm text-app-muted">
        Loading board…
      </p>
    );
  }

  return (
    <>
      {/* While a dialog is open the board behind it is inert: not focusable, not clickable, not announced. */}
      <div className="flex flex-col gap-5" inert={creating || !!openTask}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-app-muted uppercase">
              Project · {PROJECT.key}
            </p>
            <h1 className="text-2xl font-bold">{PROJECT.name}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <p
              role="status"
              aria-label="Sync status"
              className={`flex items-center gap-1.5 text-sm ${sync === 'error' ? 'text-app-danger' : 'text-app-muted'}`}
            >
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${
                  sync === 'saving'
                    ? 'bg-app-warning motion-safe:animate-pulse'
                    : sync === 'error'
                      ? 'bg-app-danger'
                      : 'bg-app-success'
                }`}
              />
              {SYNC_TEXT[sync]}
            </p>
            <button
              type="button"
              className="app-btn app-btn-secondary"
              onClick={async () => {
                if (
                  !window.confirm(
                    'Reset the board? Your changes are deleted and the starting tasks come back.',
                  )
                )
                  return;
                await call('/api/board/reset', { method: 'POST' });
                window.location.assign('/apps/board');
              }}
            >
              Reset board
            </button>
            <button ref={newTaskButton} type="button" className="app-btn" onClick={() => setCreating(true)}>
              <span aria-hidden="true">+</span> New task
            </button>
          </div>
        </div>

        <form
          role="search"
          aria-label="Filter tasks"
          className="app-card grid gap-3 p-3 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end"
          onSubmit={(e) => e.preventDefault()}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="board-search" className="text-xs font-medium text-app-muted">
              Search tasks
            </label>
            <input
              id="board-search"
              type="search"
              className="app-input text-sm text-app-text"
              placeholder="Title, description or key"
              value={filters.q}
              onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="board-label" className="text-xs font-medium text-app-muted">
              Filter by label
            </label>
            <select
              id="board-label"
              className="app-input text-sm text-app-text"
              value={filters.label}
              onChange={(e) => setFilters((f) => ({ ...f, label: e.target.value }))}
            >
              <option value="">All labels</option>
              {labelOptions.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="board-assignee" className="text-xs font-medium text-app-muted">
              Assigned to
            </label>
            <select
              id="board-assignee"
              className="app-input text-sm text-app-text"
              value={filters.assignee}
              onChange={(e) => setFilters((f) => ({ ...f, assignee: e.target.value }))}
            >
              <option value="">Anyone</option>
              <option value="none">Unassigned</option>
              {MEMBERS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="app-btn app-btn-secondary"
            disabled={!filtered}
            onClick={() => setFilters({ label: '', assignee: '', q: '' })}
          >
            Clear filters
          </button>
        </form>

        <p className="-mt-2 text-sm text-app-muted" aria-live="polite">
          {filtered ? `Showing ${visible.length} of ${tasks.length} tasks` : `${tasks.length} tasks`}
        </p>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-app-danger bg-app-surface px-3 py-2 text-sm text-app-danger"
          >
            {error}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STATUSES.map((status) => {
            const all = columnOf(tasks, status);
            const shown = all.filter((t) => matches(t, filters));
            const over = drag?.target?.status === status;
            return (
              <section
                key={status}
                data-column={status}
                aria-label={STATUS_LABELS[status]}
                className={`flex flex-col gap-3 rounded-xl border bg-app-raised p-3 ${
                  over ? 'border-app-accent' : 'border-transparent'
                }`}
              >
                <h2 className="flex items-center justify-between text-sm font-semibold">
                  {STATUS_LABELS[status]}
                  <span className="rounded-full bg-app-surface px-2 py-0.5 text-xs text-app-muted">
                    {filtered ? `${shown.length}/${all.length}` : all.length}
                  </span>
                </h2>
                <ul className="flex min-h-24 flex-1 flex-col gap-3">
                  {shown.map((task, i) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      index={i}
                      count={shown.length}
                      today={today}
                      isDragged={drag?.id === task.id && !!drag.target}
                      dropBefore={over && drag?.target?.beforeId === task.id}
                      onPointerDown={onCardPointerDown}
                      onOpen={(t) => setOpenId(t.id)}
                      onRename={rename}
                      onMoveTo={(t, s) => {
                        void moveTo(t, s, Number.MAX_SAFE_INTEGER);
                        setFocusId(t.id);
                      }}
                      onMoveBy={moveBy}
                      onDelete={remove}
                    />
                  ))}
                  {over && drag?.target?.beforeId === null && (
                    <li aria-hidden="true" className="h-1 rounded-full bg-app-accent" />
                  )}
                  {shown.length === 0 && !over && (
                    <li className="grid flex-1 place-items-center rounded-lg border border-dashed border-app-line-strong p-4 text-center text-xs text-app-muted">
                      {all.length === 0 ? 'No tasks. Drop one here.' : 'No tasks match the filters.'}
                    </li>
                  )}
                </ul>
              </section>
            );
          })}
        </div>

        <ActivityFeed refreshKey={activityKey} />
      </div>

      {drag && draggedTask && (
        <div
          aria-hidden="true"
          className="app-card pointer-events-none fixed z-50 w-60 -translate-x-1/2 -translate-y-1/2 rotate-2 p-3 text-sm font-medium"
          style={{ left: drag.x, top: drag.y }}
        >
          <span className="block text-xs text-app-muted">{draggedTask.key}</span>
          {draggedTask.title}
        </div>
      )}

      <div
        role="status"
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
      >
        {toast && (
          <div className="pointer-events-auto flex items-center gap-4 rounded-lg bg-app-text px-4 py-3 text-sm text-app-surface">
            <span>{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                className="font-semibold underline underline-offset-2"
                onClick={() => undoDelete(toast.undo!)}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>

      {creating && (
        <NewTaskDialog
          labelsInUse={labelOptions}
          onClose={() => setCreating(false)}
          onSaving={setSaving}
          onCreated={(task) => {
            setTasks((list) => [...list, task]);
            setCreating(false);
            setToast({ id: Date.now(), message: `Created ${task.key}.` });
          }}
        />
      )}
      {openTask && (
        <TaskDrawer
          key={openTask.id}
          task={openTask}
          onClose={() => setOpenId(null)}
          onSaving={setSaving}
          onCommented={replace}
          fallbackFocus={() => setFocusId(openTask.id)}
        />
      )}
    </>
  );
}
