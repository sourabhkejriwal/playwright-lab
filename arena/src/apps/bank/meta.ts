import type { AppMeta } from '~/lib/registry';

export const app: AppMeta = {
  id: 'bank',
  name: 'Tidepool Bank',
  tagline: 'Online banking: accounts, transfers, statements and cards',
  description:
    'A personal bank with checking and savings, ~35 seeded transactions, payees and statements. Practise masked ' +
    'values, native confirm dialogs, security codes, sortable paginated tables, file downloads, new tabs and a ' +
    'session-timeout warning.',
  path: '/apps/bank',
  order: 10,
  topics: ['dialogs', 'tables', 'downloads', 'new tabs', 'forms', 'timers', 'api + ui'],
};

/** The bank's main navigation, shared by every page. */
export const bankNav = [
  { href: '/apps/bank', label: 'Dashboard' },
  { href: '/apps/bank/transfers', label: 'Transfers' },
  { href: '/apps/bank/transactions', label: 'Transactions' },
  { href: '/apps/bank/payees', label: 'Payees' },
  { href: '/apps/bank/statements', label: 'Statements' },
  { href: '/apps/bank/cards', label: 'Cards' },
];
