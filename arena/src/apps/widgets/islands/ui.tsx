import { useEffect, useId, useState, type ReactNode } from 'react';

/**
 * Wraps an island so its form controls stay disabled until React has hydrated it. A click that lands on
 * server-rendered HTML before the JavaScript arrives would otherwise do nothing; this way Playwright's
 * actionability checks (which wait for "enabled") wait for the island too.
 */
export function ready<P extends object>(Component: (props: P) => ReactNode) {
  return function Ready(props: P) {
    const [hydrated, setHydrated] = useState(false);
    useEffect(() => setHydrated(true), []);
    return (
      <fieldset role="none" disabled={!hydrated} className="contents">
        <Component {...props} />
      </fieldset>
    );
  };
}

/** A titled card. Its heading names the region, so tests can scope with getByRole('region', { name }). */
export function Panel({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="app-card flex min-w-0 flex-col gap-3 p-5">
      <div>
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-app-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

/**
 * A live region for confirmations. It is always in the DOM (screen readers only announce changes to a
 * region that already exists), and shows a dash until something happens.
 */
export function Status({ children, label }: { children?: ReactNode; label?: string }) {
  return (
    <p role="status" aria-label={label} className="min-h-6 rounded bg-app-raised px-3 py-1.5 text-sm">
      {children || <span className="text-app-muted">—</span>}
    </p>
  );
}

export function Alert({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded border border-app-danger px-3 py-2 text-sm text-app-danger">
      {children}
    </div>
  );
}
