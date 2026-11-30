/** The catalogue's filters live in the page URL (`/apps/shop?q=boot&category=footwear&sort=price_asc`), so a
 *  filtered view can be linked to, reloaded, or opened straight from a test with `page.goto`. */
import { CATEGORY_IDS, SORT_IDS, type CategoryId, type SortId } from './types';

export interface Filters {
  q: string;
  categories: CategoryId[];
  /** Dollars, as typed in the price inputs. */
  minPrice: string;
  maxPrice: string;
  inStock: boolean;
  sort: SortId;
}

export const EMPTY_FILTERS: Filters = {
  q: '',
  categories: [],
  minPrice: '',
  maxPrice: '',
  inStock: false,
  sort: 'relevance',
};

const isCategory = (v: string): v is CategoryId => (CATEGORY_IDS as string[]).includes(v);
const isSort = (v: string): v is SortId => (SORT_IDS as string[]).includes(v);
const dollars = (v: string | null) => (v && /^\d+(\.\d{1,2})?$/.test(v) ? v : '');

/** Lenient: anything unrecognised is dropped. */
export function filtersFromParams(params: URLSearchParams): Filters {
  const sort = params.get('sort') ?? '';
  return {
    q: (params.get('q') ?? '').slice(0, 100),
    categories: params
      .getAll('category')
      .flatMap((c) => c.split(','))
      .filter(isCategory),
    minPrice: dollars(params.get('min')),
    maxPrice: dollars(params.get('max')),
    inStock: params.get('inStock') === 'true',
    sort: isSort(sort) ? sort : 'relevance',
  };
}

export function filtersToParams(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set('q', f.q.trim());
  for (const c of f.categories) p.append('category', c);
  if (f.minPrice) p.set('min', f.minPrice);
  if (f.maxPrice) p.set('max', f.maxPrice);
  if (f.inStock) p.set('inStock', 'true');
  if (f.sort !== 'relevance') p.set('sort', f.sort);
  return p;
}

/** A dollar amount typed in a price box → cents, or undefined when blank or not a number. */
export function toCents(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : undefined;
}
