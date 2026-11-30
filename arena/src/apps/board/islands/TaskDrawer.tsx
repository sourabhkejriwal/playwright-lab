import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { memberName, PRIORITY_LABELS, STATUS_LABELS, type Comment, type Task } from '../data';
import { ApiError, call, formatDay, tasksUrl, timeAgo } from './client';
import { useFocusTrap } from './useFocusTrap';

interface Props {
  task: Task;
  onClose: () => void;
  onCommented: (task: Task) => void;
  onSaving: (saving: boolean) => void;
  fallbackFocus: () => void;
}

/** The task detail drawer: fields at a glance, then the comment thread. */
export function TaskDrawer({ task, onClose, onCommented, onSaving, fallbackFocus }: Props) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onKeyDown = useFocusTrap(ref, onClose, { initial: closeRef, fallback: fallbackFocus });
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    call<{ items: Comment[] }>(tasksUrl(task.id, '/comments'), { signal: controller.signal })
      .then((r) => setComments(r.items))
      .catch((e) => {
        if (!controller.signal.aborted)
          setLoadError(e instanceof ApiError ? e.message : 'Could not load comments.');
      });
    return () => controller.abort();
  }, [task.id]);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return setError('Write a comment first.');
    setBusy(true);
    setError(null);
    onSaving(true);
    try {
      const comment = await call<Comment>(tasksUrl(task.id, '/comments'), { body: { body: text } });
      setComments((list) => [...(list ?? []), comment]);
      setText('');
      textRef.current?.focus();
      onCommented({ ...task, commentCount: task.commentCount + 1 });
    } catch (e) {
      setError(e instanceof ApiError ? (e.body.fields?.body ?? e.message) : 'Could not post the comment.');
    } finally {
      setBusy(false);
      onSaving(false);
    }
  }

  const assignee = memberName(task.assignee);
  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-app-text/40"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onKeyDown={onKeyDown}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-app-line bg-app-surface"
      >
        <div className="flex items-start justify-between gap-4 border-b border-app-line p-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-app-muted">{task.key}</p>
            <h2 id={`${id}-title`} className="text-lg font-semibold break-words">
              {task.title}
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="-m-1 grid size-8 shrink-0 place-items-center rounded-md text-app-muted hover:bg-app-raised"
            aria-label="Close details"
            onClick={onClose}
          >
            <span aria-hidden="true" className="text-xl leading-none">
              ×
            </span>
          </button>
        </div>

        <dl className="grid grid-cols-[7rem_1fr] gap-x-4 gap-y-2 border-b border-app-line p-5 text-sm">
          <dt className="text-app-muted">Status</dt>
          <dd>{STATUS_LABELS[task.status]}</dd>
          <dt className="text-app-muted">Priority</dt>
          <dd>{PRIORITY_LABELS[task.priority]}</dd>
          <dt className="text-app-muted">Assignee</dt>
          <dd>{assignee ?? 'Unassigned'}</dd>
          <dt className="text-app-muted">Due</dt>
          <dd>{task.dueDate ? formatDay(task.dueDate) : 'No due date'}</dd>
          <dt className="text-app-muted">Labels</dt>
          <dd>{task.labels.length ? task.labels.join(', ') : 'None'}</dd>
        </dl>

        {task.description && (
          <p className="border-b border-app-line p-5 text-sm whitespace-pre-wrap">{task.description}</p>
        )}

        <section className="flex flex-1 flex-col gap-4 p-5" aria-labelledby={`${id}-comments`}>
          <h3 id={`${id}-comments`} className="font-semibold">
            Comments ({task.commentCount})
          </h3>
          {loadError && (
            <p role="alert" className="text-sm text-app-danger">
              {loadError}
            </p>
          )}
          {comments === null && !loadError ? (
            <p className="text-sm text-app-muted">Loading comments…</p>
          ) : (
            comments &&
            (comments.length === 0 ? (
              <p className="text-sm text-app-muted">No comments yet.</p>
            ) : (
              <ol className="flex flex-col gap-3" aria-label="Comments">
                {comments.map((c) => (
                  <li key={c.id} className="rounded-lg bg-app-raised p-3 text-sm">
                    <p className="mb-1 text-xs text-app-muted">
                      <span className="font-semibold text-app-text">{c.author}</span> · {timeAgo(c.createdAt)}
                    </p>
                    <p className="whitespace-pre-wrap">{c.body}</p>
                  </li>
                ))}
              </ol>
            ))
          )}
          <form onSubmit={onSubmit} noValidate className="mt-auto flex flex-col gap-2">
            <label htmlFor={`${id}-c`} className="text-sm font-medium">
              Add a comment
            </label>
            <textarea
              id={`${id}-c`}
              ref={textRef}
              className="app-input min-h-20"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-c-error` : undefined}
            />
            {error && (
              <p id={`${id}-c-error`} role="alert" className="text-xs text-app-danger">
                {error}
              </p>
            )}
            <button type="submit" className="app-btn self-end" disabled={busy}>
              {busy ? 'Posting…' : 'Post comment'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
