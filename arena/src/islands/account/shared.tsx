import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { ApiError } from '../api';
import { Field } from '../Field';

/** Server and browser render times the same way (UTC), so hydration never disagrees about a time zone. */
export function formatTime(iso: string | null): string {
  if (!iso) return 'never';
  return `${new Date(iso).toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })} UTC`;
}

export function errorText(e: unknown): string {
  return e instanceof ApiError ? e.body.message : 'Something went wrong. Try again.';
}

export function fieldErrors(e: unknown): Record<string, string> {
  return e instanceof ApiError ? (e.body.fields ?? {}) : {};
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-term border border-fail/50 px-3 py-2 text-sm text-fail">
      {children}
    </p>
  );
}

export function Status({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="text-sm text-pass">
      {children}
    </p>
  );
}

interface PasswordDialogProps {
  title: string;
  description: string;
  confirmLabel: string;
  /** Resolves when done; throws an ApiError to show inside the dialog. */
  onConfirm: (password: string) => Promise<void>;
  onClose: () => void;
}

/** A modal <dialog> that asks for the account password before a sensitive change. */
export function PasswordDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: PasswordDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password') ?? '');
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await onConfirm(password);
    } catch (e) {
      setError(errorText(e));
      setFields(fieldErrors(e));
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby="password-dialog-title"
      aria-modal="true"
      onCancel={onClose}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-term border border-line-strong bg-surface p-5 text-text backdrop:bg-bg/80"
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <h3 id="password-dialog-title" className="text-bright">
          {title}
        </h3>
        <p className="text-sm text-muted">{description}</p>
        {error && <Alert>{error}</Alert>}
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          error={fields.password}
        />
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="term-btn" disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </button>
          <button type="button" className="term-btn term-btn-quiet" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
