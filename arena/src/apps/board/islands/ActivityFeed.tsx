import { useEffect, useState } from 'react';
import type { Activity } from '../data';
import { ApiError, call, timeAgo } from './client';

interface Props {
  /** Bumped by the board after each saved change, so the feed loads again. */
  refreshKey: number;
}

/** Recent board events from the (deliberately slow) activity endpoint, with a spinner while it loads. */
export function ActivityFeed({ refreshKey }: Props) {
  const [items, setItems] = useState<Activity[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setItems(null);
    setError(null);
    call<{ items: Activity[] }>('/api/board/activity', { signal: controller.signal })
      .then((r) => setItems(r.items))
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof ApiError ? e.message : 'Could not load activity.');
      });
    return () => controller.abort();
  }, [refreshKey]);

  return (
    <section
      aria-labelledby="activity-heading"
      aria-busy={items === null && !error}
      className="app-card p-4 sm:p-5"
    >
      <h2 id="activity-heading" className="mb-3 font-semibold">
        Activity
      </h2>
      {error ? (
        <p role="alert" className="text-sm text-app-danger">
          {error}
        </p>
      ) : items === null ? (
        <p role="status" className="flex items-center gap-2 text-sm text-app-muted">
          <span
            aria-hidden="true"
            className="size-4 rounded-full border-2 border-app-line border-t-app-accent motion-safe:animate-spin"
          />
          Loading activity…
        </p>
      ) : items.length === 0 ? (
        <p className="text-sm text-app-muted">Nothing has happened yet.</p>
      ) : (
        <ol aria-label="Recent activity" className="flex flex-col divide-y divide-app-line text-sm">
          {items.map((a) => (
            <li key={a.id} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2">
              <span>
                <span className="font-semibold">{a.actor}</span> {a.message}
              </span>
              <time dateTime={a.createdAt} className="text-xs text-app-muted">
                {timeAgo(a.createdAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
