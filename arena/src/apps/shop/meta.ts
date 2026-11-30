import type { AppMeta } from '~/lib/registry';

export const app: AppMeta = {
  id: 'shop',
  name: 'Northpeak Outfitters',
  tagline: 'online shop · outdoor gear',
  description:
    'An outdoor gear store with search suggestions, filters, variants, a cart with coupons and a three-step checkout whose card fields live in an iframe. Every account has its own cart, orders and stock.',
  path: '/apps/shop',
  order: 20,
  topics: ['combobox', 'filters', 'page.route', 'iframes', 'postMessage', 'toasts', 'api + ui'],
};
