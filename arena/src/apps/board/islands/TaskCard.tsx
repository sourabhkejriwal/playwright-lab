import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { memberName, PRIORITY_LABELS, STATUSES, STATUS_LABELS, type Status, type Task } from '../data';
import { formatDay, initials } from './client';

interface Props {
  task: Task;
  /** Index among the cards shown in its column, and how many are shown. */
  index: number;
  count: number;
  today: string | null;
  isDragged: boolean;
  /** A drop marker above this card while something is dragged over it. */
  dropBefore: boolean;
  onPointerDown: (event: PointerEvent<HTMLElement>, task: Task) => void;
  onOpen: (task: Task) => void;
  onRename: (task: Task, title: string) => void;
  onMoveTo: (task: Task, status: Status) => void;
  onMoveBy: (task: Task, delta: -1 | 1) => void;
  onDelete: (task: Task) => void;
}

const PRIORITY_STYLE = {
  urgent: 'border-app-danger text-app-danger',
  high: 'border-app-warning text-app-warning',
  medium: 'border-app-line-strong text-app-muted',
  low: 'border-app-line text-app-muted',
} as const;

export function TaskCard(props: Props) {
  const { task, today, isDragged, dropBefore } = props;
  const titleId = useId();
  const [editing, setEditing] = useState(false);
  const assignee = memberName(task.assignee);
  const overdue = !!(today && task.dueDate && task.dueDate < today && task.status !== 'done');

  return (
    <li
      data-task-id={task.id}
      onPointerDown={(e) => !editing && props.onPointerDown(e, task)}
      className={`relative select-none ${
        dropBefore
          ? 'before:absolute before:inset-x-0 before:-top-1.5 before:h-1 before:rounded-full before:bg-app-accent'
          : ''
      }`}
    >
      <article
        aria-labelledby={titleId}
        className={`app-card flex cursor-grab flex-col gap-2 p-3 transition-opacity ${isDragged ? 'opacity-40' : ''}`}
      >
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            className="rounded text-xs font-semibold text-app-muted hover:text-app-accent hover:underline"
            aria-label={`Open ${task.key}`}
            onClick={() => props.onOpen(task)}
          >
            {task.key}
          </button>
          <CardMenu {...props} onRename={() => setEditing(true)} />
        </div>

        {editing ? (
          <RenameInput
            title={task.title}
            onDone={(title) => {
              setEditing(false);
              if (title !== null && title !== task.title) props.onRename(task, title);
            }}
          />
        ) : (
          <h3
            id={titleId}
            className="text-sm leading-snug font-medium break-words"
            onDoubleClick={() => setEditing(true)}
            title="Double-click to rename"
          >
            {task.title}
          </h3>
        )}

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className={`rounded border px-1.5 py-0.5 font-medium ${PRIORITY_STYLE[task.priority]}`}>
            {PRIORITY_LABELS[task.priority]}
            <span className="sr-only"> priority</span>
          </span>
          {task.labels.map((label) => (
            <span key={label} className="rounded-full bg-app-raised px-2 py-0.5 font-medium">
              {label}
            </span>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-app-muted">
          <span className="flex items-center gap-3">
            {task.dueDate && (
              <span className={overdue ? 'font-semibold text-app-danger' : ''}>
                {overdue ? 'Overdue · ' : 'Due '}
                {formatDay(task.dueDate)}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="size-3.5 fill-none stroke-current"
                strokeWidth="1.5"
              >
                <path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z" strokeLinejoin="round" />
              </svg>
              {task.commentCount}
              <span className="sr-only">{task.commentCount === 1 ? ' comment' : ' comments'}</span>
            </span>
          </span>
          {assignee ? (
            <span
              className="grid size-6 place-items-center rounded-full bg-app-accent text-[0.65rem] font-semibold text-app-on-accent"
              title={assignee}
            >
              <span aria-hidden="true">{initials(assignee)}</span>
              <span className="sr-only">Assigned to {assignee}</span>
            </span>
          ) : (
            <span className="sr-only">Unassigned</span>
          )}
        </div>
      </article>
    </li>
  );
}

/** Inline title editor: Enter or blur saves, Escape cancels. */
function RenameInput({ title, onDone }: { title: string; onDone: (title: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  function finish(value: string | null) {
    if (finished.current) return;
    finished.current = true;
    const trimmed = value?.trim();
    onDone(trimmed ? trimmed.slice(0, 120) : null);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      finish(event.currentTarget.value);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      finish(null);
    }
  }

  return (
    <input
      ref={ref}
      defaultValue={title}
      aria-label="Task title"
      maxLength={120}
      className="app-input px-2 py-1 text-sm"
      onKeyDown={onKeyDown}
      onBlur={(e) => finish(e.currentTarget.value)}
    />
  );
}

/** The card's "⋯" menu: the keyboard (and touch) way to open, rename, reorder, move and delete. */
function CardMenu({
  task,
  index,
  count,
  onOpen,
  onRename,
  onMoveTo,
  onMoveBy,
  onDelete,
}: Omit<Props, 'onRename'> & { onRename: () => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const items: { label: string; run: () => void; danger?: boolean }[] = [
    { label: 'Open details', run: () => onOpen(task) },
    { label: 'Rename', run: onRename },
    ...(index > 0 ? [{ label: 'Move up', run: () => onMoveBy(task, -1) }] : []),
    ...(index < count - 1 ? [{ label: 'Move down', run: () => onMoveBy(task, 1) }] : []),
    ...STATUSES.filter((s) => s !== task.status).map((s) => ({
      label: `Move to ${STATUS_LABELS[s]}`,
      run: () => onMoveTo(task, s),
    })),
    { label: 'Delete', run: () => onDelete(task), danger: true },
  ];

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node) && event.target !== buttonRef.current)
        setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  function onMenuKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const all = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => all[(i + all.length) % all.length]?.focus();
    if (event.key === 'ArrowDown') go(at + 1);
    else if (event.key === 'ArrowUp') go(at - 1);
    else if (event.key === 'Home') go(0);
    else if (event.key === 'End') go(all.length - 1);
    else if (event.key === 'Escape') {
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === 'Tab') setOpen(false);
    else return;
    event.preventDefault();
  }

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        data-menu-button
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-label={`Actions for ${task.key}`}
        className="grid size-7 place-items-center rounded-md text-app-muted hover:bg-app-raised hover:text-app-text"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-current">
          <circle cx="3" cy="8" r="1.5" />
          <circle cx="8" cy="8" r="1.5" />
          <circle cx="13" cy="8" r="1.5" />
        </svg>
      </button>
      {open && (
        <ul
          ref={menuRef}
          id={`${id}-menu`}
          role="menu"
          aria-label={`Actions for ${task.key}`}
          onKeyDown={onMenuKeyDown}
          className="absolute top-full right-0 z-30 mt-1 w-48 rounded-lg border border-app-line bg-app-surface py-1 text-sm"
        >
          {items.map((item) => (
            <li key={item.label} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={`block w-full px-3 py-1.5 text-left hover:bg-app-raised focus:bg-app-raised ${
                  item.danger ? 'text-app-danger' : ''
                }`}
                onClick={() => {
                  setOpen(false);
                  item.run();
                }}
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
