import { useId, useRef, useState, type SubmitEvent } from 'react';
import { PRIORITIES, PRIORITY_LABELS, type Priority, type Task } from '../data';
import { ApiError, call, tasksUrl } from './client';
import { AssigneeCombobox } from './AssigneeCombobox';
import { TagInput } from './TagInput';
import { useFocusTrap } from './useFocusTrap';

interface Props {
  labelsInUse: string[];
  onClose: () => void;
  onCreated: (task: Task) => void;
  onSaving: (saving: boolean) => void;
}

const TITLE_MAX = 120;

export function NewTaskDialog({ labelsInUse, onClose, onCreated, onSaving }: Props) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const onKeyDown = useFocusTrap(ref, onClose, { initial: titleRef });
  // One key per dialog: a double submit (or a retry after a network error) cannot create two tasks.
  const idempotencyKey = useRef(crypto.randomUUID());

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [labels, setLabels] = useState<string[]>([]);
  const [assignee, setAssignee] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = title.trim();
    const local: Record<string, string> = {};
    if (!trimmed) local.title = 'Enter a title.';
    else if (trimmed.length > TITLE_MAX) local.title = `Title must be at most ${TITLE_MAX} characters.`;
    setErrors(local);
    setFormError(null);
    if (local.title) return titleRef.current?.focus();

    setBusy(true);
    onSaving(true);
    try {
      const task = await call<Task>(tasksUrl(), {
        body: { title: trimmed, description, priority, labels, assignee, dueDate: dueDate || null },
        headers: { 'idempotency-key': idempotencyKey.current },
      });
      onCreated(task);
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.body.fields ?? {});
        setFormError(e.body.message);
      } else setFormError('Could not reach the server. Try again.');
      setBusy(false);
    } finally {
      onSaving(false);
    }
  }

  const titleError = errors.title;
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-app-text/40 p-4 sm:items-center">
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onKeyDown={onKeyDown}
        className="app-card my-auto w-full max-w-lg p-5 sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            New task
          </h2>
          <button
            type="button"
            className="-m-1 grid size-8 place-items-center rounded-md text-app-muted hover:bg-app-raised"
            aria-label="Close"
            onClick={onClose}
          >
            <span aria-hidden="true" className="text-xl leading-none">
              ×
            </span>
          </button>
        </div>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          {formError && (
            <p role="alert" className="rounded-lg border border-app-danger px-3 py-2 text-sm text-app-danger">
              {formError}
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <label htmlFor={`${id}-t`} className="text-sm font-medium">
                Title
              </label>
              <span
                className={`text-xs ${title.trim().length > TITLE_MAX ? 'text-app-danger' : 'text-app-muted'}`}
              >
                {title.trim().length}/{TITLE_MAX}
              </span>
            </div>
            <input
              id={`${id}-t`}
              ref={titleRef}
              className="app-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              aria-invalid={titleError ? true : undefined}
              aria-describedby={titleError ? `${id}-t-error` : undefined}
              autoComplete="off"
            />
            {titleError && (
              <p id={`${id}-t-error`} className="text-xs text-app-danger">
                {titleError}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-d`} className="text-sm font-medium">
              Description
            </label>
            <textarea
              id={`${id}-d`}
              className="app-input min-h-20"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={errors.description ? true : undefined}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-p`} className="text-sm font-medium">
                Priority
              </label>
              <select
                id={`${id}-p`}
                className="app-input"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-due`} className="text-sm font-medium">
                Due date
              </label>
              <input
                id={`${id}-due`}
                type="date"
                className="app-input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                aria-invalid={errors.dueDate ? true : undefined}
              />
              {errors.dueDate && <p className="text-xs text-app-danger">{errors.dueDate}</p>}
            </div>
          </div>
          <TagInput
            label="Labels"
            value={labels}
            onChange={setLabels}
            suggestions={labelsInUse}
            error={errors.labels}
          />
          <AssigneeCombobox
            label="Assignee"
            value={assignee}
            onChange={setAssignee}
            error={errors.assignee}
          />
          <div className="mt-2 flex flex-wrap justify-end gap-3">
            <button type="button" className="app-btn app-btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="app-btn" disabled={busy}>
              {busy ? 'Creating…' : 'Create task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
