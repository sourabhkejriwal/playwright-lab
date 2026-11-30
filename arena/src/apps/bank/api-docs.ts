import type { ApiDocGroup } from '~/lib/registry';

const account = {
  id: 'acc_…',
  kind: 'checking',
  name: 'Everyday Checking',
  accountNumber: '40218821',
  balanceCents: 481237,
  availableCents: 481237,
};

const transfer = {
  id: 'trf_…',
  reference: 'TP-7KQ2MZ',
  status: 'completed',
  fromAccountId: 'acc_…',
  fromAccountName: 'Everyday Checking',
  payeeId: 'pay_…',
  payeeName: 'Maya Okafor',
  amountCents: 25000,
  note: 'Concert tickets',
  createdAt: '2026-11-30T10:15:00.000Z',
  completedAt: '2026-11-30T10:15:00.000Z',
  codeExpiresAt: null,
};

const payee = {
  id: 'pay_…',
  name: 'Maya Okafor',
  accountNumber: '73142050',
  routingCode: '31-08-52',
  bankName: 'Kelpstone Credit Union',
  nickname: 'Rent share',
  createdAt: '2026-08-02T00:00:00.000Z',
};

const statement = {
  id: 'stm_…',
  accountId: 'acc_…',
  accountName: 'Everyday Checking',
  accountNumber: '40218821',
  period: '2026-10',
  periodStart: '2026-10-01T00:00:00.000Z',
  periodEnd: '2026-10-31T23:59:59.999Z',
  openingBalanceCents: 403545,
  closingBalanceCents: 447852,
  totalInCents: 250499,
  totalOutCents: 206192,
  transactionCount: 11,
};

const card = {
  id: 'card_…',
  accountId: 'acc_…',
  name: 'Tidepool Debit',
  last4: '5530',
  expires: '08/29',
  frozen: false,
  spendingLimitCents: 150000,
};

const unauthorized = { 401: 'Not signed in.' };

export const apiDocs: ApiDocGroup = {
  id: 'bank',
  title: 'Tidepool Bank',
  description:
    'Accounts, transactions, transfers, payees, statements and cards of the signed-in user. Money is always an ' +
    'integer number of cents. A user sees only their own data: another user’s ids answer 404. ' +
    'Data is seeded on first use; POST /api/bank/reset restores the defaults.',
  order: 10,
  endpoints: [
    {
      method: 'GET',
      path: '/api/bank/accounts',
      summary: 'The checking and savings accounts with their balances.',
      response: { items: [account] },
      statuses: { 200: 'The accounts.', ...unauthorized },
    },
    {
      method: 'GET',
      path: '/api/bank/transactions',
      summary: 'Transactions, filtered, sorted and paginated. Debits have a negative amountCents.',
      params: {
        type: '`all` (default), `debit` or `credit` (plural forms work too).',
        q: 'Text to find in the description or note (case-insensitive).',
        from: 'Earliest posting date, `YYYY-MM-DD` (UTC, inclusive).',
        to: 'Latest posting date, `YYYY-MM-DD` (UTC, inclusive).',
        accountId: 'Only this account.',
        sort: '`date` (default) or `amount` (signed: debits sort below credits).',
        order: '`desc` (default) or `asc`.',
        page: 'Page number, from 1.',
        pageSize: '1–100, default 10.',
      },
      response: {
        items: [
          {
            id: 'txn_…',
            accountId: 'acc_…',
            accountName: 'Everyday Checking',
            postedAt: '2026-10-02T14:00:00.000Z',
            description: 'Kiln Street Ceramics',
            category: 'Shopping',
            type: 'debit',
            amountCents: -5800,
            note: null,
            transferId: null,
          },
        ],
        page: 1,
        pageSize: 10,
        total: 35,
      },
      statuses: { 200: 'A page of transactions.', ...unauthorized, 422: 'A query parameter is invalid.' },
    },
    {
      method: 'GET',
      path: '/api/bank/transactions.csv',
      summary:
        'Every transaction matching the same filters as /transactions (no pagination) as a CSV file download ' +
        '(`Content-Disposition: attachment`). Columns: Date, Description, Category, Account, Type, Amount, Note.',
      params: { 'type, q, from, to, accountId, sort, order': 'As for GET /api/bank/transactions.' },
      statuses: { 200: 'text/csv attachment.', ...unauthorized, 422: 'A query parameter is invalid.' },
    },
    {
      method: 'GET',
      path: '/api/bank/transfers',
      summary: 'Transfers, newest first, including ones still waiting for a security code.',
      params: { page: 'Page number, from 1.', pageSize: '1–100, default 10.' },
      response: { items: [transfer], page: 1, pageSize: 10, total: 1 },
      statuses: { 200: 'A page of transfers.', ...unauthorized },
    },
    {
      method: 'POST',
      path: '/api/bank/transfers',
      summary:
        'Send money to a payee. Up to $1,000.00 it completes at once (201). Above that it answers 202 and texts a ' +
        '6-digit security code to the simulated phone (GET /api/bank/notifications) about 2 seconds later; ' +
        'confirm it with POST /api/bank/transfers/{id}/confirm within 5 minutes.',
      body: { fromAccountId: 'acc_…', payeeId: 'pay_…', amountCents: 25000, note: 'Concert tickets' },
      response: {
        status: 'completed',
        transfer,
        account: { ...account, balanceCents: 456237, availableCents: 456237 },
      },
      statuses: {
        201: 'Sent: `{ status: "completed", transfer, account }` with the new balance.',
        202: 'Over $1,000: `{ status: "code_required", transferId, codeExpiresAt, sentTo }`.',
        ...unauthorized,
        422: '`validation_failed` (fields), or `insufficient_funds` when the amount is more than the available balance.',
      },
    },
    {
      method: 'POST',
      path: '/api/bank/transfers/{id}/confirm',
      summary:
        'Approve a transfer over $1,000 with the security code from the phone. Three wrong codes stop it.',
      body: { code: '482913' },
      response: { status: 'completed', transfer, account },
      statuses: {
        200: 'Sent.',
        ...unauthorized,
        404: 'No such transfer for this user.',
        409: '`already_completed`, `transfer_failed`, or `too_many_attempts` (the third wrong code).',
        410: '`code_expired`: more than 5 minutes passed.',
        422: '`invalid_code` (with attempts left), `validation_failed`, or `insufficient_funds`.',
      },
    },
    {
      method: 'GET',
      path: '/api/bank/notifications',
      summary:
        'Text messages that have reached the customer’s simulated phone (security codes), newest first.',
      response: {
        items: [
          {
            id: 'ntf_…',
            transferId: 'trf_…',
            title: 'Tidepool Bank',
            body: 'Your security code is 482913. Use it to approve your $1,500.00 transfer to …',
            deliveredAt: '2026-11-30T10:15:02.000Z',
          },
        ],
      },
      statuses: { 200: 'Delivered messages.', ...unauthorized },
    },
    {
      method: 'GET',
      path: '/api/bank/payees',
      summary: 'Saved payees, sorted by name.',
      response: { items: [payee] },
      statuses: { 200: 'The payees.', ...unauthorized },
    },
    {
      method: 'POST',
      path: '/api/bank/payees',
      summary:
        'Add a payee. The 8-digit account number ends in a mod-11 check digit (weights 8,7,6,5,4,3,2 over the ' +
        'first seven digits). Routing codes: 20-41-77, 31-08-52, 44-19-63, 58-72-04.',
      body: {
        name: 'Rowan Ellery',
        accountNumber: '12345679',
        routingCode: '58-72-04',
        nickname: 'Pottery class',
      },
      response: { ...payee, name: 'Rowan Ellery', accountNumber: '12345679', routingCode: '58-72-04' },
      statuses: {
        201: 'Added.',
        ...unauthorized,
        409: '`payee_exists`: same account number and routing code.',
        422: '`validation_failed` with a message per field.',
      },
    },
    {
      method: 'DELETE',
      path: '/api/bank/payees/{id}',
      summary: 'Remove a payee. Past transfers keep the payee’s name.',
      response: { id: 'pay_…', deleted: true },
      statuses: { 200: 'Deleted.', ...unauthorized, 404: 'No such payee for this user.' },
    },
    {
      method: 'GET',
      path: '/api/bank/statements',
      summary: 'Monthly statements, newest first, with balances worked out from the transactions.',
      response: { items: [statement] },
      statuses: { 200: 'The statements.', ...unauthorized },
    },
    {
      method: 'GET',
      path: '/api/bank/statements/{id}',
      summary: 'One statement with the month’s transactions, oldest first.',
      response: { statement, transactions: ['…'] },
      statuses: { 200: 'The statement.', ...unauthorized, 404: 'No such statement for this user.' },
    },
    {
      method: 'GET',
      path: '/api/bank/cards',
      summary: 'The debit card(s).',
      response: { items: [card] },
      statuses: { 200: 'The cards.', ...unauthorized },
    },
    {
      method: 'PATCH',
      path: '/api/bank/cards/{id}',
      summary: 'Freeze or unfreeze a card and/or set its monthly spending limit ($100–$5,000 in $50 steps).',
      body: { frozen: true, spendingLimitCents: 250000 },
      response: { ...card, frozen: true, spendingLimitCents: 250000 },
      statuses: { 200: 'Updated card.', ...unauthorized, 404: 'No such card.', 422: 'Invalid value.' },
    },
    {
      method: 'POST',
      path: '/api/bank/reset',
      summary: 'Wipe the caller’s bank data and seed the defaults again.',
      response: { ok: true },
      statuses: { 200: 'Reset.', ...unauthorized },
    },
  ],
};
