import { useCallback, useEffect, useState, type SubmitEvent } from 'react';
import { Panel, Status, ready } from './ui';

interface Props {
  /** Random per page load, so ids like #coupon-3fa2 never match twice. */
  idSuffix: string;
}

function WaitingLab({ idSuffix }: Props) {
  return (
    <>
      <div className="grid gap-5 md:grid-cols-2">
        <DelayedSummary />
        <TermsCountdown />
      </div>
      <Notifications />
      <div className="grid gap-5 md:grid-cols-2">
        <CouponForm idSuffix={idSuffix} />
        <Inventory />
      </div>
    </>
  );
}

/** The result appears 2 s after the click. */
function DelayedSummary() {
  const [state, setState] = useState<'idle' | 'working' | 'done'>('idle');
  return (
    <Panel title="Weekly summary" description="The summary appears about two seconds after you ask for it.">
      <div>
        <button
          type="button"
          className="app-btn"
          disabled={state === 'working'}
          onClick={() => {
            setState('working');
            setTimeout(() => setState('done'), 2000);
          }}
        >
          Generate summary
        </button>
      </div>
      {state === 'working' && <p className="text-sm text-app-muted">Crunching the numbers…</p>}
      {state === 'done' && (
        <div className="rounded border border-app-success px-3 py-2 text-sm">
          <p className="font-semibold text-app-success">Summary ready</p>
          <p>18 tasks done, 3 overdue, 5 in review.</p>
        </div>
      )}
    </Panel>
  );
}

/** Disabled for 3 s while it counts down, then enabled. */
function TermsCountdown() {
  const [left, setLeft] = useState(3);
  const [accepted, setAccepted] = useState(false);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return (
    <Panel title="Terms of service" description="You have to wait before you can accept.">
      <p className="max-h-20 overflow-y-auto rounded bg-app-raised p-2 text-xs text-app-muted">
        By using the Widget Lab you agree to write deterministic tests, to avoid fixed sleeps, and to prefer
        web-first assertions over polling by hand.
      </p>
      <div>
        <button
          type="button"
          className="app-btn"
          disabled={left > 0 || accepted}
          onClick={() => setAccepted(true)}
        >
          {left > 0 ? `Accept terms (${left})` : 'Accept terms'}
        </button>
      </div>
      <Status>{accepted ? 'Terms accepted.' : ''}</Status>
    </Panel>
  );
}

const NOTES = [
  { id: 'n1', text: 'Build #812 passed on main' },
  { id: 'n2', text: 'Priya commented on "Checkout redesign"' },
  { id: 'n3', text: 'Your export is ready to download' },
];

/**
 * Every change re-renders the whole list with new keys, so React replaces each <li>: an ElementHandle taken
 * before a click points at a detached node afterwards, while a locator simply finds the new one.
 */
function Notifications() {
  const [read, setRead] = useState<string[]>([]);
  const [version, setVersion] = useState(0);
  const unread = NOTES.length - read.length;
  const mark = (id: string) => {
    setRead((r) => (r.includes(id) ? r : [...r, id]));
    setVersion((v) => v + 1);
  };
  return (
    <Panel
      title="Notifications"
      description="Marking one as read re-renders the whole list: every row is a brand-new element afterwards."
    >
      <ul className="flex flex-col gap-2" aria-label="Notifications">
        {NOTES.map((n) => {
          const isRead = read.includes(n.id);
          return (
            <li
              key={`${n.id}-${version}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded border border-app-line px-3 py-2 text-sm"
            >
              <span className={isRead ? 'text-app-muted' : 'font-semibold'}>
                {n.text}
                {isRead && ' (read)'}
              </span>
              <button
                type="button"
                className="app-btn app-btn-secondary px-2 py-1 text-xs"
                disabled={isRead}
                onClick={() => mark(n.id)}
                aria-label={`Mark "${n.text}" as read`}
              >
                Mark as read
              </button>
            </li>
          );
        })}
      </ul>
      <Status>{unread === 0 ? 'All caught up.' : `${unread} unread`}</Status>
    </Panel>
  );
}

/** The ids change on every page load, so `#coupon-…` selectors break; the label never changes. */
function CouponForm({ idSuffix }: Props) {
  const [status, setStatus] = useState('');
  const inputId = `coupon-${idSuffix}`;
  function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('coupon') ?? '')
      .trim()
      .toUpperCase();
    setStatus(code === 'SAVE10' ? 'Coupon SAVE10 applied: 10% off your order.' : `Unknown coupon "${code}".`);
  }
  return (
    <Panel title="Coupon" description="Inspect this form: its ids are different every time the page loads.">
      <form id={`coupon-form-${idSuffix}`} onSubmit={onSubmit} className="flex flex-col gap-2">
        <label htmlFor={inputId} className="text-sm">
          Coupon code
        </label>
        <input id={inputId} name="coupon" className="app-input" placeholder="e.g. SAVE10" />
        <p className="text-xs text-app-muted">
          This load's input id: <code className="font-mono">#{inputId}</code>
        </p>
        <div>
          <button id={`apply-${idSuffix}`} type="submit" className="app-btn">
            Apply coupon
          </button>
        </div>
      </form>
      <Status>{status}</Status>
    </Panel>
  );
}

interface Item {
  sku: string;
  name: string;
  stock: number;
}

/** A spinner while the request is in flight (the API answers after 1.5 s), then the table. */
function Inventory() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setItems(null);
    setError('');
    fetch('/api/widgets/inventory?delayMs=1500')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { items: Item[] }) => setItems(data.items))
      .catch(() => setError('Could not load the inventory.'));
  }, []);
  useEffect(load, [load]);
  return (
    <Panel title="Inventory" description="Loaded from the server, which takes about 1.5 seconds.">
      {!items && !error && (
        <div role="progressbar" aria-label="Loading inventory" className="flex items-center gap-2 text-sm">
          <span className="inline-block size-4 rounded-full border-2 border-app-line-strong border-t-app-accent motion-safe:animate-spin" />
          Loading…
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {items && (
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Inventory</caption>
          <thead>
            <tr className="border-b border-app-line">
              <th className="py-1">SKU</th>
              <th className="py-1">Product</th>
              <th className="py-1 text-right">In stock</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.sku} className="border-b border-app-line">
                <td className="py-1 font-mono text-xs">{i.sku}</td>
                <td className="py-1">{i.name}</td>
                <td className="py-1 text-right">{i.stock === 0 ? 'Out of stock' : i.stock}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div>
        <button
          type="button"
          className="app-btn app-btn-secondary"
          onClick={load}
          disabled={!items && !error}
        >
          Reload inventory
        </button>
      </div>
    </Panel>
  );
}

export default ready(WaitingLab);
