import { useEffect, useRef, useState, type SetStateAction } from 'react';
import { api } from '~/islands/api';
import { formatDate, formatSigned, type Page, type TransactionJson } from '../shared';
import { ErrorMessage, useHydrated } from './ui';

export interface Filters {
  type: 'all' | 'debit' | 'credit';
  q: string;
  from: string;
  to: string;
  sort: 'date' | 'amount';
  order: 'asc' | 'desc';
  page: number;
}

interface Props {
  initial: Page<TransactionJson>;
  filters: Filters;
}

const PAGE_SIZE = 10;

/** Query string for the API and the page URL; defaults are left out. */
export function filtersToQuery(f: Filters, withPage = true): string {
  const p = new URLSearchParams();
  if (f.type !== 'all') p.set('type', f.type);
  if (f.q.trim()) p.set('q', f.q.trim());
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.sort !== 'date') p.set('sort', f.sort);
  if (f.order !== 'desc') p.set('order', f.order);
  if (withPage && f.page > 1) p.set('page', String(f.page));
  return p.toString();
}

const TYPES = [
  { value: 'all', label: 'All' },
  { value: 'debit', label: 'Debits' },
  { value: 'credit', label: 'Credits' },
] as const;

export default function Transactions({ initial, filters: initialFilters }: Props) {
  const hydrated = useHydrated();
  const [filters, setFiltersState] = useState<Filters>(initialFilters);
  const [search, setSearch] = useState(initialFilters.q);
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  // The table is marked busy in the same render as the filter change, so aria-busy never lags behind.
  const setFilters = (next: SetStateAction<Filters>) => {
    setLoading(true);
    setFiltersState(next);
  };
  const [error, setError] = useState<string | null>(null);
  const firstRun = useRef(true);
  const requestId = useRef(0);

  // Debounce typing in the search box.
  useEffect(() => {
    if (search === filters.q) return;
    const t = window.setTimeout(() => setFilters((f) => ({ ...f, q: search, page: 1 })), 300);
    return () => window.clearTimeout(t);
  }, [search, filters.q]);

  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    const query = filtersToQuery(filters);
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    api<Page<TransactionJson>>(`/api/bank/transactions?${query}&pageSize=${PAGE_SIZE}`)
      .then((res) => {
        // Only the newest request may update the table.
        if (id === requestId.current) setData(res);
      })
      .catch(() => id === requestId.current && setError('Could not load transactions. Try again.'))
      .finally(() => id === requestId.current && setLoading(false));
  }, [filters]);

  const update = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, page: 1, ...patch }));
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const firstRow = data.total === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const lastRow = Math.min(data.total, data.page * data.pageSize);
  const csvQuery = filtersToQuery(filters, false);

  function sortBy(column: Filters['sort']) {
    setFilters((f) => ({
      ...f,
      page: 1,
      sort: column,
      order: f.sort === column ? (f.order === 'desc' ? 'asc' : 'desc') : 'desc',
    }));
  }

  const ariaSort = (column: Filters['sort']) =>
    filters.sort === column ? (filters.order === 'asc' ? 'ascending' : 'descending') : 'none';
  const arrow = (column: Filters['sort']) =>
    filters.sort === column ? (filters.order === 'asc' ? '▲' : '▼') : '↕';

  return (
    <div className="flex flex-col gap-4">
      <form
        className="app-card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] lg:items-end"
        aria-label="Filter transactions"
        onSubmit={(e) => e.preventDefault()}
      >
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Type</legend>
          <div className="flex rounded-lg border border-app-line-strong p-0.5">
            {TYPES.map((t) => (
              <label
                key={t.value}
                className={`relative cursor-pointer rounded-md px-3 py-1.5 text-sm has-focus-visible:outline-2 ${
                  filters.type === t.value ? 'bg-app-accent text-app-on-accent' : 'text-app-text'
                }`}
              >
                <input
                  type="radio"
                  name="type"
                  value={t.value}
                  className="absolute inset-0 cursor-pointer appearance-none rounded-md opacity-0"
                  checked={filters.type === t.value}
                  disabled={!hydrated}
                  onChange={() => update({ type: t.value })}
                />
                {t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="txn-search" className="text-sm font-medium">
            Search
          </label>
          <input
            id="txn-search"
            type="search"
            className="app-input"
            placeholder="Merchant or note"
            value={search}
            disabled={!hydrated}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="txn-from" className="text-sm font-medium">
            From
          </label>
          <input
            id="txn-from"
            type="date"
            className="app-input"
            value={filters.from}
            max={filters.to || undefined}
            disabled={!hydrated}
            onChange={(e) => update({ from: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="txn-to" className="text-sm font-medium">
            To
          </label>
          <input
            id="txn-to"
            type="date"
            className="app-input"
            value={filters.to}
            min={filters.from || undefined}
            disabled={!hydrated}
            onChange={(e) => update({ to: e.target.value })}
          />
        </div>
        <button
          type="button"
          className="app-btn app-btn-secondary"
          disabled={!hydrated}
          onClick={() => {
            setSearch('');
            setFilters({ type: 'all', q: '', from: '', to: '', sort: 'date', order: 'desc', page: 1 });
          }}
        >
          Clear filters
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm text-app-muted">
          {data.total === 0
            ? 'No transactions match your filters.'
            : `Showing ${firstRow}–${lastRow} of ${data.total} ${data.total === 1 ? 'transaction' : 'transactions'}`}
        </p>
        <a
          href={`/api/bank/transactions.csv${csvQuery ? `?${csvQuery}` : ''}`}
          className="app-btn app-btn-secondary text-app-text! no-underline"
          download
        >
          Download CSV
        </a>
      </div>
      <ErrorMessage message={error} />

      <div className="app-card overflow-x-auto">
        <table className="w-full text-left text-sm md:min-w-[40rem]" aria-busy={loading}>
          <caption className="sr-only">Transactions</caption>
          <thead className="border-b border-app-line bg-app-raised text-app-muted">
            <tr>
              <th scope="col" aria-sort={ariaSort('date')} className="px-4 py-2 font-medium">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-medium"
                  disabled={!hydrated}
                  onClick={() => sortBy('date')}
                >
                  Date <span aria-hidden="true">{arrow('date')}</span>
                </button>
              </th>
              <th scope="col" className="px-4 py-2 font-medium">
                Description
              </th>
              <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell">
                Category
              </th>
              <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell">
                Account
              </th>
              <th scope="col" aria-sort={ariaSort('amount')} className="px-4 py-2 text-right font-medium">
                <button
                  type="button"
                  className="inline-flex items-center gap-1 font-medium"
                  disabled={!hydrated}
                  onClick={() => sortBy('amount')}
                >
                  Amount <span aria-hidden="true">{arrow('amount')}</span>
                </button>
              </th>
            </tr>
          </thead>
          <tbody className={`divide-y divide-app-line ${loading ? 'opacity-60' : ''}`}>
            {data.items.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-2.5 whitespace-nowrap">{formatDate(t.postedAt)}</td>
                <td className="px-4 py-2.5">
                  <span className="font-medium">{t.description}</span>
                  {t.note && <span className="block text-xs text-app-muted">{t.note}</span>}
                </td>
                <td className="hidden px-4 py-2.5 text-app-muted md:table-cell">{t.category}</td>
                <td className="hidden px-4 py-2.5 whitespace-nowrap text-app-muted md:table-cell">
                  {t.accountName}
                </td>
                <td
                  className={`px-4 py-2.5 text-right whitespace-nowrap tabular-nums ${
                    t.type === 'credit' ? 'text-app-success' : ''
                  }`}
                >
                  {formatSigned(t.amountCents)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.items.length === 0 && (
          <p className="px-4 py-6 text-center text-sm text-app-muted">Nothing here.</p>
        )}
      </div>

      <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
        <button
          type="button"
          className="app-btn app-btn-secondary"
          disabled={!hydrated || filters.page <= 1}
          onClick={() => setFilters((f) => ({ ...f, page: f.page - 1 }))}
        >
          Previous
        </button>
        <p className="text-sm text-app-muted" aria-live="polite">
          Page {data.page} of {pages}
        </p>
        <button
          type="button"
          className="app-btn app-btn-secondary"
          disabled={!hydrated || filters.page >= pages}
          onClick={() => setFilters((f) => ({ ...f, page: f.page + 1 }))}
        >
          Next
        </button>
      </nav>
    </div>
  );
}
