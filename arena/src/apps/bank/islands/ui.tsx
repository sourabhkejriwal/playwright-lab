/** Small building blocks shared by the Tidepool Bank islands. */
import { useEffect, useId, useState, type ReactNode } from 'react';

/**
 * False on the server and in the first client render, true once React has hydrated. Controls stay disabled
 * until then, so a click that lands before the island is interactive is never silently lost.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}

export interface FieldIds {
  id: string;
  hintId: string;
  errorId: string;
}

export function useFieldIds(): FieldIds {
  const id = useId();
  return { id, hintId: `${id}-hint`, errorId: `${id}-error` };
}

/** ARIA wiring for an input or select: invalid state, hint and error message. */
export function controlProps(ids: FieldIds, error?: string | null, hint?: string) {
  return {
    id: ids.id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': hint ? ids.hintId : undefined,
    'aria-errormessage': error ? ids.errorId : undefined,
  } as const;
}

interface FieldProps {
  ids: FieldIds;
  label: string;
  error?: string | null;
  hint?: string;
  children: ReactNode;
}

/** A labelled control with an optional hint and inline error. */
export function Field({ ids, label, error, hint, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={ids.id} className="text-sm font-medium text-app-text">
        {label}
      </label>
      {children}
      {hint && (
        <p id={ids.hintId} className="text-xs text-app-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={ids.errorId} className="text-sm text-app-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** The page's single confirmation region. Kept mounted so screen readers announce changes. */
export function StatusMessage({
  message,
  tone = 'success',
}: {
  message: string | null;
  tone?: 'success' | 'info';
}) {
  return (
    <div role="status" className={message ? '' : 'sr-only'}>
      {message && (
        <p
          className={`rounded-lg border px-4 py-3 text-sm ${
            tone === 'success'
              ? 'border-app-success bg-app-surface text-app-success'
              : 'border-app-line-strong bg-app-surface text-app-text'
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}

export function ErrorMessage({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-lg border border-app-danger bg-app-surface px-4 py-3 text-sm text-app-danger"
    >
      {message}
    </p>
  );
}
