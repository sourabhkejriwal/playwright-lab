import { z } from 'zod';
import { apiError } from '~/lib/http';
import { CATEGORY_IDS, SORT_IDS } from './types';
import type { ProductQuery } from './server';

const flag = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((v) => v === 'true' || v === '1');
const cents = z.coerce.number().int('Use whole cents').min(0, 'Must be 0 or more').optional();

const ProductParams = z
  .object({
    q: z.string().max(100, 'Keep it under 100 characters').optional(),
    category: z.array(z.enum(CATEGORY_IDS, { message: `One of: ${CATEGORY_IDS.join(', ')}` })).optional(),
    minPrice: cents,
    maxPrice: cents,
    inStock: flag,
    sort: z.enum(SORT_IDS, { message: `One of: ${SORT_IDS.join(', ')}` }).optional(),
    page: z.coerce.number().int().min(1, 'Pages start at 1').default(1),
    pageSize: z.coerce.number().int().min(1).max(48, 'At most 48').default(12),
  })
  .refine((v) => v.minPrice === undefined || v.maxPrice === undefined || v.minPrice <= v.maxPrice, {
    message: 'minPrice must not be above maxPrice',
    path: ['minPrice'],
  });

/** Validation errors as the arena's 422 response. */
function invalid(error: z.ZodError): Response {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[String(issue.path[0] ?? '_')] ??= issue.message;
  return apiError(422, 'validation_failed', 'Some query parameters are invalid.', fields);
}

/** `category` may repeat (`?category=packs&category=camping`) or be comma-separated. Empty values are ignored. */
export function parseProductQuery(url: URL): { query: ProductQuery } | { response: Response } {
  const raw: Record<string, unknown> = {};
  for (const [key, value] of url.searchParams) {
    if (value === '') continue;
    if (key === 'category') {
      raw.category = [...((raw.category as string[]) ?? []), ...value.split(',').filter(Boolean)];
    } else raw[key] = value;
  }
  const result = ProductParams.safeParse(raw);
  if (!result.success) return { response: invalid(result.error) };
  const { category, ...rest } = result.data;
  return { query: { ...rest, categories: category } };
}

const PageParams = z.object({
  page: z.coerce.number().int().min(1, 'Pages start at 1').default(1),
  pageSize: z.coerce.number().int().min(1).max(50, 'At most 50').default(10),
});

export function parsePageQuery(url: URL): { page: number; pageSize: number } | { response: Response } {
  const raw = Object.fromEntries([...url.searchParams].filter(([, v]) => v !== ''));
  const result = PageParams.safeParse(raw);
  return result.success ? result.data : { response: invalid(result.error) };
}
