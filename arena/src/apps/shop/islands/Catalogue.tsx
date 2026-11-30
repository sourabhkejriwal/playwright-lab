/**
 * The catalogue: search with suggestions, filters, sort, a results count, "Load more" (12 at a time),
 * an empty state and an error state with "Try again". Products always load in the browser, from
 * GET /api/shop/products, so a test can mock that call with page.route().
 */
import { withHydration } from './hydration';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '~/islands/api';
import { CATEGORIES, SORTS, type CategoryId, type Page, type ProductSummary, type SortId } from '../types';
import { EMPTY_FILTERS, filtersToParams, toCents, type Filters } from '../catalogue-url';
import { SearchBox } from './SearchBox';
import { ProductCard } from './ProductCard';

const PAGE_SIZE = 12;
const PRICE_DEBOUNCE_MS = 400;

type Status = 'loading' | 'ready' | 'error';

function Catalogue({ initial }: { initial: Filters }) {
  const [draft, setDraft] = useState(initial.q);
  const [filters, setFilters] = useState<Filters>(initial);
  // The price boxes update `filters` only after typing pauses.
  const [minPrice, setMinPrice] = useState(initial.minPrice);
  const [maxPrice, setMaxPrice] = useState(initial.maxPrice);

  const [items, setItems] = useState<ProductSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<Status>('loading');
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const latest = useRef(0);

  const priceError = useMemo(() => {
    const min = toCents(minPrice);
    const max = toCents(maxPrice);
    if ((minPrice && min === undefined) || (maxPrice && max === undefined)) return 'Enter prices as numbers';
    if (min !== undefined && max !== undefined && min > max)
      return 'Min price must not be more than max price';
    return null;
  }, [minPrice, maxPrice]);

  useEffect(() => {
    if (priceError) return;
    const timer = setTimeout(
      () =>
        setFilters((f) =>
          f.minPrice === minPrice && f.maxPrice === maxPrice ? f : { ...f, minPrice, maxPrice },
        ),
      PRICE_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [minPrice, maxPrice, priceError]);

  const fetchPage = useCallback(
    (pageNo: number) => {
      const params = new URLSearchParams();
      if (filters.q.trim()) params.set('q', filters.q.trim());
      for (const c of filters.categories) params.append('category', c);
      const min = toCents(filters.minPrice);
      const max = toCents(filters.maxPrice);
      if (min !== undefined) params.set('minPrice', String(min));
      if (max !== undefined) params.set('maxPrice', String(max));
      if (filters.inStock) params.set('inStock', 'true');
      if (filters.sort !== 'relevance') params.set('sort', filters.sort);
      params.set('page', String(pageNo));
      params.set('pageSize', String(PAGE_SIZE));
      return api<Page<ProductSummary>>(`/api/shop/products?${params}`);
    },
    [filters],
  );

  const loadFirst = useCallback(async () => {
    const request = ++latest.current;
    setStatus('loading');
    setMoreFailed(false);
    try {
      const data = await fetchPage(1);
      if (request !== latest.current) return; // filters changed again meanwhile
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setPage(1);
      setStatus('ready');
    } catch {
      if (request === latest.current) setStatus('error');
    }
  }, [fetchPage]);

  useEffect(() => {
    void loadFirst();
    const query = filtersToParams(filters).toString();
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
  }, [filters, loadFirst]);

  async function loadMore() {
    const request = latest.current;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const data = await fetchPage(page + 1);
      if (request !== latest.current) return;
      setItems((prev) => [...prev, ...(data.items ?? [])]);
      setTotal(data.total ?? 0);
      setPage(page + 1);
    } catch {
      if (request === latest.current) setMoreFailed(true);
    } finally {
      if (request === latest.current) setLoadingMore(false);
    }
  }

  const update = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const toggleCategory = (id: CategoryId, on: boolean) =>
    update({ categories: on ? [...filters.categories, id] : filters.categories.filter((c) => c !== id) });
  function clearAll() {
    setDraft('');
    setMinPrice('');
    setMaxPrice('');
    setFilters(EMPTY_FILTERS);
  }

  const hasMore = status === 'ready' && items.length < total;
  return (
    <div className="flex flex-col gap-6">
      <SearchBox value={draft} onChange={setDraft} onSearch={(q) => update({ q })} />

      <div className="grid gap-6 lg:grid-cols-[15rem_1fr]">
        <aside aria-label="Filters" className="app-card flex flex-col gap-5 self-start p-4">
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">Category</legend>
            <div className="flex flex-wrap gap-x-4 gap-y-2 lg:flex-col">
              {CATEGORIES.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-app-accent"
                    checked={filters.categories.includes(c.id)}
                    onChange={(e) => toggleCategory(c.id, e.target.checked)}
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset aria-describedby={priceError ? 'price-error' : undefined}>
            <legend className="mb-2 text-sm font-semibold">Price</legend>
            <div className="flex items-center gap-2">
              <label className="flex flex-1 flex-col gap-1 text-xs text-app-muted">
                Min price ($)
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  className="app-input"
                  value={minPrice}
                  aria-invalid={priceError ? true : undefined}
                  onChange={(e) => setMinPrice(e.target.value)}
                />
              </label>
              <label className="flex flex-1 flex-col gap-1 text-xs text-app-muted">
                Max price ($)
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  className="app-input"
                  value={maxPrice}
                  aria-invalid={priceError ? true : undefined}
                  onChange={(e) => setMaxPrice(e.target.value)}
                />
              </label>
            </div>
            {priceError && (
              <p id="price-error" className="mt-1.5 text-xs text-app-danger">
                {priceError}
              </p>
            )}
          </fieldset>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-app-accent"
              checked={filters.inStock}
              onChange={(e) => update({ inStock: e.target.checked })}
            />
            In stock only
          </label>
        </aside>

        <section aria-label="Results" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p role="status" className="text-sm text-app-muted">
              {status === 'loading'
                ? 'Loading products…'
                : status === 'ready'
                  ? `Showing ${items.length} of ${total} ${total === 1 ? 'product' : 'products'}`
                  : ''}
            </p>
            <label className="flex items-center gap-2 text-sm">
              Sort by
              <select
                className="app-input w-auto"
                value={filters.sort}
                onChange={(e) => update({ sort: e.target.value as SortId })}
              >
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {filters.q && (
            <p className="text-sm">
              Results for <strong>“{filters.q}”</strong>{' '}
              <button
                type="button"
                className="text-app-accent underline"
                onClick={() => {
                  setDraft('');
                  update({ q: '' });
                }}
              >
                Clear search
              </button>
            </p>
          )}

          {status === 'error' ? (
            <div className="app-card flex flex-col items-start gap-3 p-6">
              <p role="alert" className="font-semibold text-app-danger">
                We couldn’t load products. Check your connection and try again.
              </p>
              <button type="button" className="app-btn" onClick={() => void loadFirst()}>
                Try again
              </button>
            </div>
          ) : status === 'ready' && items.length === 0 ? (
            <div className="app-card flex flex-col items-start gap-2 p-6">
              <h2 className="text-lg font-semibold">No products match</h2>
              <p className="text-sm text-app-muted">
                Try a different search, or clear the filters to see everything.
              </p>
              <button type="button" className="app-btn app-btn-secondary mt-2" onClick={clearAll}>
                Clear filters
              </button>
            </div>
          ) : (
            <ul
              aria-label="Products"
              aria-busy={status === 'loading'}
              className={`grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 xl:grid-cols-3 ${
                status === 'loading' ? 'opacity-60' : ''
              }`}
            >
              {items.map((p) => (
                <li key={p.id}>
                  <ProductCard product={p} />
                </li>
              ))}
            </ul>
          )}

          {hasMore && (
            <div className="flex flex-col items-center gap-2 pt-2">
              {/* The name stays "Load more" while loading, so a test can find it again; it is disabled instead. */}
              <button
                type="button"
                className="app-btn app-btn-secondary"
                disabled={loadingMore}
                aria-busy={loadingMore}
                onClick={() => void loadMore()}
              >
                {loadingMore && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border-2 border-app-line-strong border-t-app-accent motion-safe:animate-spin"
                  />
                )}
                Load more
              </button>
              {loadingMore && <p className="text-sm text-app-muted">Loading more products…</p>}
              {moreFailed && (
                <p role="alert" className="text-sm text-app-danger">
                  Couldn’t load more products. Try again.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default withHydration(Catalogue);
