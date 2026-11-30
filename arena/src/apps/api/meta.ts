import type { AppMeta } from '~/lib/registry';

export const app: AppMeta = {
  id: 'api',
  name: 'REST API',
  tagline: 'API testing with Playwright’s request context',
  description:
    'No browser needed: drive the Tasklane REST API with Playwright’s request fixture. Check status codes and validation errors, page ' +
    'and sort a collection, use ETags for optimistic concurrency, retry safely with idempotency keys and back off ' +
    'when rate limited.',
  path: '/docs/api',
  order: 40,
  topics: ['request', 'status codes', 'pagination', 'etag', 'idempotency', 'rate limits'],
};
