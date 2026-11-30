/**
 * Tidepool Bank server logic, shared by the pages under /apps/bank and the APIs under /api/bank.
 * Every function takes the signed-in user's id and scopes each query to it.
 * Functions that can fail return a ready-to-send error Response instead of throwing.
 */
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { getDb, type Db } from '~/lib/db';
import { newId, numericCode, safeEqual, sha256 } from '~/lib/crypto';
import { apiError, notFound } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import type { User } from '~/lib/auth/users';
import {
  BANK_NAME,
  CARD_LIMIT_MAX_CENTS,
  CARD_LIMIT_MIN_CENTS,
  CARD_LIMIT_STEP_CENTS,
  MAX_TRANSFER_CENTS,
  SECURITY_CODE_DELIVERY_MS,
  SECURITY_CODE_MAX_ATTEMPTS,
  SECURITY_CODE_THRESHOLD_CENTS,
  SECURITY_CODE_TTL_SECONDS,
  bankForRouting,
  formatMoney,
  isValidAccountNumber,
  routingCodes,
  type AccountJson,
  type CardJson,
  type Page,
  type PayeeJson,
  type StatementJson,
  type TransactionJson,
  type TransferJson,
} from './shared';

/** The phone number security codes go to, as the UI shows it. */
export const PHONE_HINT = '•••• 0142';

/* ------------------------------------------------------------------ seed data */

const CHECKING = { name: 'Everyday Checking', number: '40218821', balance: 481_237 };
const SAVINGS = { name: 'High-Yield Savings', number: '40217736', balance: 1_265_000 };

const SEED_PAYEES = [
  { name: 'Maya Okafor', number: '73142050', routing: '31-08-52', nickname: 'Rent share' },
  { name: 'Coastline Property Mgmt', number: '66509181', routing: '44-19-63', nickname: 'Landlord' },
  { name: 'Theo Lindqvist', number: '20874634', routing: '20-41-77', nickname: 'Climbing club' },
];

type SeedTxn = [
  daysAgo: number,
  hour: number,
  description: string,
  category: string,
  cents: number,
  savings?: true,
];

/**
 * 35 transactions over the last ~16 weeks, so each of the three statement months has activity:
 * 27 debits, 8 credits. Most recent first.
 */
const SEED_TRANSACTIONS: SeedTxn[] = [
  [1, 8, 'Bluebird Coffee Roasters', 'Dining', -485],
  [3, 18, 'Greenleaf Market', 'Groceries', -8642],
  [4, 9, 'Payroll · Brightwave Studio', 'Income', 248_000],
  [5, 7, 'Metro Transit monthly pass', 'Transport', -4500],
  [8, 20, 'Pinecone Pizza', 'Dining', -2760],
  [10, 10, 'Voltline Electric', 'Utilities', -11_234],
  [13, 3, 'Stackwise Cloud Storage', 'Subscriptions', -999],
  [16, 17, 'Greenleaf Market', 'Groceries', -6418],
  [18, 6, 'Interest payment', 'Interest', 4127, true],
  [20, 13, 'Lumen Hardware', 'Home', -14_327],
  [22, 16, 'Fernway Pharmacy', 'Health', -1840],
  [25, 9, 'Rent · Coastline Property Mgmt', 'Housing', -165_000],
  [26, 12, 'Mobile cheque deposit', 'Deposit', 15_000],
  [30, 8, 'Bluebird Coffee Roasters', 'Dining', -620],
  [34, 11, 'Orbit Mobile', 'Utilities', -5500],
  [36, 19, 'Cinder & Sage Bistro', 'Dining', -7290],
  [40, 18, 'Greenleaf Market', 'Groceries', -9105],
  [43, 9, 'Payroll · Brightwave Studio', 'Income', 248_000],
  [46, 7, 'Northstar Fitness', 'Health', -3900],
  [47, 14, 'Refund · Paperleaf Books', 'Shopping', 2499],
  [49, 15, 'Paperleaf Books', 'Shopping', -2499],
  [52, 10, 'Voltline Electric', 'Utilities', -9876],
  [57, 6, 'Interest payment', 'Interest', 3988, true],
  [62, 9, 'Rent · Coastline Property Mgmt', 'Housing', -165_000],
  [65, 17, 'Harborline Ferry', 'Transport', -1250],
  [69, 18, 'Greenleaf Market', 'Groceries', -7763],
  [73, 3, 'Stackwise Cloud Storage', 'Subscriptions', -999],
  [77, 14, 'Kiln Street Ceramics', 'Shopping', -5800],
  [81, 9, 'Payroll · Brightwave Studio', 'Income', 248_000],
  [86, 20, 'Pinecone Pizza', 'Dining', -3145],
  [91, 11, 'Orbit Mobile', 'Utilities', -5500],
  [98, 6, 'Interest payment', 'Interest', 3851, true],
  [101, 9, 'Rent · Coastline Property Mgmt', 'Housing', -165_000],
  [108, 16, 'Wavelength Records', 'Entertainment', -4215],
  [114, 18, 'Greenleaf Market', 'Groceries', -10_236],
];

const DAY = 86_400_000;

/** 'YYYY-MM' of the month `offset` months before the current UTC month. */
function periodBefore(now: Date, offset: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function periodBounds(period: string): { start: Date; end: Date } {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)) };
}

async function seed(db: Db, userId: string): Promise<void> {
  const now = new Date();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const checkingId = newId('acc');
  const savingsId = newId('acc');
  await db.query(
    `INSERT INTO bank_accounts (id, user_id, kind, name, account_number, balance_cents, position)
     VALUES ($1, $3, 'checking', $4, $5, $6, 0), ($2, $3, 'savings', $7, $8, $9, 1)`,
    [
      checkingId,
      savingsId,
      userId,
      CHECKING.name,
      CHECKING.number,
      CHECKING.balance,
      SAVINGS.name,
      SAVINGS.number,
      SAVINGS.balance,
    ],
  );

  for (const [i, p] of SEED_PAYEES.entries()) {
    await db.query(
      `INSERT INTO bank_payees (id, user_id, name, account_number, routing_code, nickname, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [newId('pay'), userId, p.name, p.number, p.routing, p.nickname, new Date(today - (120 - i) * DAY)],
    );
  }

  const params: unknown[] = [userId];
  const rows = SEED_TRANSACTIONS.map(([daysAgo, hour, description, category, cents, savings]) => {
    params.push(
      newId('txn'),
      savings ? savingsId : checkingId,
      new Date(today - daysAgo * DAY + hour * 3_600_000),
      description,
      category,
      cents,
    );
    const n = params.length;
    return `($${n - 5}, $1, $${n - 4}, $${n - 3}, $${n - 2}, $${n - 1}, $${n})`;
  });
  await db.query(
    `INSERT INTO bank_transactions (id, user_id, account_id, posted_at, description, category, amount_cents)
     VALUES ${rows.join(', ')}`,
    params,
  );

  await db.query(
    `INSERT INTO bank_cards (id, user_id, account_id, name, last4, expires, frozen, spending_limit_cents)
     VALUES ($1, $2, $3, $4, '5530', '08/29', false, 150000)`,
    [newId('card'), userId, checkingId, 'Tidepool Debit'],
  );

  for (const offset of [3, 2, 1]) {
    const period = periodBefore(now, offset);
    await db.query(
      'INSERT INTO bank_statements (id, user_id, account_id, period, created_at) VALUES ($1, $2, $3, $4, $5)',
      [newId('stm'), userId, checkingId, period, periodBounds(period).end],
    );
  }
}

/** Seeds the user's bank on first use. Safe to call on every request. */
export async function ensureSeeded(user: { id: string }): Promise<void> {
  const db = await getDb();
  const done = await db.one('SELECT 1 FROM bank_profiles WHERE user_id = $1', [user.id]);
  if (done) return;
  await db.tx(async (t) => {
    const fresh = await t.query(
      'INSERT INTO bank_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING RETURNING user_id',
      [user.id],
    );
    if (fresh.length > 0) await seed(t, user.id);
  });
}

/** Wipes every bank row of the user and seeds the defaults again. */
export async function resetBank(user: { id: string }): Promise<void> {
  const db = await getDb();
  await db.tx(async (t) => {
    for (const table of [
      'bank_notifications',
      'bank_transactions',
      'bank_transfers',
      'bank_statements',
      'bank_cards',
      'bank_payees',
      'bank_accounts',
    ]) {
      await t.query(`DELETE FROM ${table} WHERE user_id = $1`, [user.id]);
    }
    await t.query(
      'INSERT INTO bank_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET seeded_at = now()',
      [user.id],
    );
    await seed(t, user.id);
  });
}

/** For API handlers: the signed-in user with their bank seeded, or a 401 Response. */
export async function bankUser(locals: App.Locals): Promise<User | Response> {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  await ensureSeeded(user);
  return user;
}

/* ------------------------------------------------------------------ accounts */

interface AccountRow {
  id: string;
  kind: 'checking' | 'savings';
  name: string;
  account_number: string;
  balance_cents: number;
}

const toAccount = (r: AccountRow): AccountJson => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  accountNumber: r.account_number,
  balanceCents: r.balance_cents,
  availableCents: r.balance_cents,
});

export async function listAccounts(userId: string): Promise<AccountJson[]> {
  const db = await getDb();
  const rows = await db.query<AccountRow>(
    'SELECT id, kind, name, account_number, balance_cents FROM bank_accounts WHERE user_id = $1 ORDER BY position',
    [userId],
  );
  return rows.map(toAccount);
}

async function getAccount(db: Db, userId: string, id: string): Promise<AccountJson | undefined> {
  const row = await db.one<AccountRow>(
    'SELECT id, kind, name, account_number, balance_cents FROM bank_accounts WHERE user_id = $1 AND id = $2',
    [userId, id],
  );
  return row && toAccount(row);
}

/* ------------------------------------------------------------------ transactions */

interface TransactionRow {
  id: string;
  account_id: string;
  account_name: string;
  posted_at: Date;
  description: string;
  category: string;
  amount_cents: number;
  note: string | null;
  transfer_id: string | null;
}

const toTransaction = (r: TransactionRow): TransactionJson => ({
  id: r.id,
  accountId: r.account_id,
  accountName: r.account_name,
  postedAt: new Date(r.posted_at).toISOString(),
  description: r.description,
  category: r.category,
  type: r.amount_cents < 0 ? 'debit' : 'credit',
  amountCents: r.amount_cents,
  note: r.note,
  transferId: r.transfer_id,
});

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD.')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Not a real date.');

export const TransactionQuery = z.object({
  type: z
    .enum(['all', 'debit', 'credit', 'debits', 'credits'])
    .default('all')
    .transform((t) => (t === 'debits' ? 'debit' : t === 'credits' ? 'credit' : t)),
  q: z.string().trim().max(100).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  accountId: z.string().max(60).optional(),
  sort: z.enum(['date', 'amount']).default('date'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(10),
});
export type TransactionFilters = z.infer<typeof TransactionQuery>;

/** Validates query parameters against a schema: the data, or a 422 Response. */
export function parseQuery<S extends z.ZodType>(
  url: URL,
  schema: S,
): { data: z.infer<S> } | { response: Response } {
  const raw: Record<string, string> = {};
  for (const [k, v] of url.searchParams) if (v !== '') raw[k] = v;
  const result = schema.safeParse(raw);
  if (result.success) return { data: result.data };
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message;
  return { response: apiError(422, 'validation_failed', 'Some query parameters are invalid.', fields) };
}

function transactionWhere(userId: string, f: TransactionFilters): { where: string; params: unknown[] } {
  const params: unknown[] = [userId];
  const clauses = ['t.user_id = $1'];
  if (f.type === 'debit') clauses.push('t.amount_cents < 0');
  if (f.type === 'credit') clauses.push('t.amount_cents > 0');
  if (f.q) {
    params.push(`%${f.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    clauses.push(`(t.description ILIKE $${params.length} OR coalesce(t.note, '') ILIKE $${params.length})`);
  }
  if (f.from) {
    params.push(new Date(`${f.from}T00:00:00Z`));
    clauses.push(`t.posted_at >= $${params.length}`);
  }
  if (f.to) {
    params.push(new Date(Date.parse(`${f.to}T00:00:00Z`) + DAY));
    clauses.push(`t.posted_at < $${params.length}`);
  }
  if (f.accountId) {
    params.push(f.accountId);
    clauses.push(`t.account_id = $${params.length}`);
  }
  return { where: clauses.join(' AND '), params };
}

function orderBy(f: TransactionFilters): string {
  const dir = f.order === 'asc' ? 'ASC' : 'DESC';
  return f.sort === 'amount' ? `t.amount_cents ${dir}, t.posted_at DESC, t.id` : `t.posted_at ${dir}, t.id`;
}

const TXN_COLUMNS = `t.id, t.account_id, a.name AS account_name, t.posted_at, t.description, t.category,
  t.amount_cents, t.note, t.transfer_id`;

export async function queryTransactions(
  userId: string,
  f: TransactionFilters,
): Promise<Page<TransactionJson>> {
  const db = await getDb();
  const { where, params } = transactionWhere(userId, f);
  const count = await db.one<{ n: number }>(
    `SELECT count(*)::int AS n FROM bank_transactions t WHERE ${where}`,
    params,
  );
  const rows = await db.query<TransactionRow>(
    `SELECT ${TXN_COLUMNS} FROM bank_transactions t JOIN bank_accounts a ON a.id = t.account_id
     WHERE ${where} ORDER BY ${orderBy(f)}
     LIMIT ${f.pageSize} OFFSET ${(f.page - 1) * f.pageSize}`,
    params,
  );
  return { items: rows.map(toTransaction), page: f.page, pageSize: f.pageSize, total: count?.n ?? 0 };
}

const csvCell = (v: string): string => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Every transaction matching the filters (pagination ignored), as CSV with a header row. */
export async function transactionsCsv(userId: string, f: TransactionFilters): Promise<string> {
  const db = await getDb();
  const { where, params } = transactionWhere(userId, f);
  const rows = await db.query<TransactionRow>(
    `SELECT ${TXN_COLUMNS} FROM bank_transactions t JOIN bank_accounts a ON a.id = t.account_id
     WHERE ${where} ORDER BY ${orderBy(f)}`,
    params,
  );
  const lines = [['Date', 'Description', 'Category', 'Account', 'Type', 'Amount', 'Note'].join(',')];
  for (const r of rows.map(toTransaction)) {
    lines.push(
      [
        r.postedAt.slice(0, 10),
        r.description,
        r.category,
        r.accountName,
        r.type,
        (r.amountCents / 100).toFixed(2),
        r.note ?? '',
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return `${lines.join('\r\n')}\r\n`;
}

/* ------------------------------------------------------------------ payees */

interface PayeeRow {
  id: string;
  name: string;
  account_number: string;
  routing_code: string;
  nickname: string | null;
  created_at: Date;
}

const toPayee = (r: PayeeRow): PayeeJson => ({
  id: r.id,
  name: r.name,
  accountNumber: r.account_number,
  routingCode: r.routing_code,
  bankName: bankForRouting(r.routing_code),
  nickname: r.nickname,
  createdAt: new Date(r.created_at).toISOString(),
});

export async function listPayees(userId: string): Promise<PayeeJson[]> {
  const db = await getDb();
  const rows = await db.query<PayeeRow>('SELECT * FROM bank_payees WHERE user_id = $1 ORDER BY lower(name)', [
    userId,
  ]);
  return rows.map(toPayee);
}

export const PayeeInput = z.object({
  name: z
    .string({ error: 'Enter the payee’s name.' })
    .trim()
    .min(2, 'Enter the payee’s full name (at least 2 characters).')
    .max(60, 'Keep the name under 60 characters.'),
  accountNumber: z
    .string({ error: 'Enter the account number.' })
    .trim()
    .regex(/^\d{8}$/, 'Account numbers have 8 digits.')
    .refine(isValidAccountNumber, 'This account number is not valid. Check it and try again.'),
  routingCode: z.enum(routingCodes, { error: 'Choose the payee’s bank.' }),
  nickname: z
    .string()
    .trim()
    .max(30, 'Keep the nickname under 30 characters.')
    .optional()
    .transform((v) => v || null),
});

export async function addPayee(
  userId: string,
  input: z.infer<typeof PayeeInput>,
): Promise<PayeeJson | Response> {
  const db = await getDb();
  const row = await db.one<PayeeRow>(
    `INSERT INTO bank_payees (id, user_id, name, account_number, routing_code, nickname)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (user_id, account_number, routing_code) DO NOTHING RETURNING *`,
    [newId('pay'), userId, input.name, input.accountNumber, input.routingCode, input.nickname],
  );
  if (!row) {
    return apiError(409, 'payee_exists', 'You already have a payee with that account number.', {
      accountNumber: 'You already have a payee with this account number.',
    });
  }
  return toPayee(row);
}

export async function deletePayee(userId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const rows = await db.query('DELETE FROM bank_payees WHERE user_id = $1 AND id = $2 RETURNING id', [
    userId,
    id,
  ]);
  return rows.length > 0;
}

/* ------------------------------------------------------------------ transfers */

interface TransferRow {
  id: string;
  reference: string | null;
  status: TransferJson['status'];
  from_account_id: string;
  from_account_name: string;
  payee_id: string | null;
  payee_name: string;
  amount_cents: number;
  note: string | null;
  created_at: Date;
  completed_at: Date | null;
  code_expires_at: Date | null;
  code_hash: string | null;
  code_attempts: number;
}

const toTransfer = (r: TransferRow): TransferJson => ({
  id: r.id,
  reference: r.reference,
  status: r.status,
  fromAccountId: r.from_account_id,
  fromAccountName: r.from_account_name,
  payeeId: r.payee_id,
  payeeName: r.payee_name,
  amountCents: r.amount_cents,
  note: r.note,
  createdAt: new Date(r.created_at).toISOString(),
  completedAt: r.completed_at ? new Date(r.completed_at).toISOString() : null,
  codeExpiresAt:
    r.code_expires_at && r.status === 'code_required' ? new Date(r.code_expires_at).toISOString() : null,
});

const TRANSFER_SELECT = `SELECT tr.*, a.name AS from_account_name FROM bank_transfers tr
  JOIN bank_accounts a ON a.id = tr.from_account_id`;

export async function listTransfers(
  userId: string,
  page: number,
  pageSize: number,
): Promise<Page<TransferJson>> {
  const db = await getDb();
  const count = await db.one<{ n: number }>(
    'SELECT count(*)::int AS n FROM bank_transfers WHERE user_id = $1',
    [userId],
  );
  const rows = await db.query<TransferRow>(
    `${TRANSFER_SELECT} WHERE tr.user_id = $1 ORDER BY tr.created_at DESC, tr.id
     LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`,
    [userId],
  );
  return { items: rows.map(toTransfer), page, pageSize, total: count?.n ?? 0 };
}

export const TransferInput = z.object({
  fromAccountId: z
    .string({ error: 'Choose the account to send from.' })
    .min(1, 'Choose the account to send from.'),
  payeeId: z.string({ error: 'Choose who to pay.' }).min(1, 'Choose who to pay.'),
  amountCents: z
    .number({ error: 'Enter the amount in cents, as a whole number.' })
    .int('Enter the amount in cents, as a whole number.')
    .positive('Enter an amount greater than 0.')
    .max(MAX_TRANSFER_CENTS, `The most you can send at once is ${formatMoney(MAX_TRANSFER_CENTS)}.`),
  note: z
    .string()
    .trim()
    .max(140, 'Keep the note under 140 characters.')
    .optional()
    .transform((v) => v || null),
});

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newReference(): string {
  return `TP-${[...randomBytes(6)].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('')}`;
}

const insufficient = (available: number): Response =>
  apiError(422, 'insufficient_funds', `Insufficient funds: only ${formatMoney(available)} is available.`, {
    amountCents: `Insufficient funds: only ${formatMoney(available)} is available.`,
  });

export type TransferResult =
  | { status: 'completed'; transfer: TransferJson; account: AccountJson }
  | { status: 'code_required'; transferId: string; codeExpiresAt: string; sentTo: string };

/** Debits the account, records the transaction and completes the transfer. Run inside a transaction. */
async function settle(
  t: Db,
  userId: string,
  transfer: {
    id: string;
    fromAccountId: string;
    payeeName: string;
    amountCents: number;
    note: string | null;
  },
): Promise<{ transfer: TransferJson; account: AccountJson } | Response> {
  // The balance check and the debit are one statement, so two transfers can't both spend the same money.
  const debited = await t.query(
    `UPDATE bank_accounts SET balance_cents = balance_cents - $1
     WHERE user_id = $2 AND id = $3 AND balance_cents >= $1 RETURNING id`,
    [transfer.amountCents, userId, transfer.fromAccountId],
  );
  if (debited.length === 0) {
    const acc = await getAccount(t, userId, transfer.fromAccountId);
    return insufficient(acc?.availableCents ?? 0);
  }
  await t.query(
    `UPDATE bank_transfers SET status = 'completed', reference = $1, completed_at = now(), code_hash = NULL
     WHERE user_id = $2 AND id = $3`,
    [newReference(), userId, transfer.id],
  );
  await t.query(
    `INSERT INTO bank_transactions (id, user_id, account_id, posted_at, description, category, amount_cents, note, transfer_id)
     VALUES ($1, $2, $3, now(), $4, 'Transfer', $5, $6, $7)`,
    [
      newId('txn'),
      userId,
      transfer.fromAccountId,
      `Transfer to ${transfer.payeeName}`,
      -transfer.amountCents,
      transfer.note,
      transfer.id,
    ],
  );
  const row = await t.one<TransferRow>(`${TRANSFER_SELECT} WHERE tr.user_id = $1 AND tr.id = $2`, [
    userId,
    transfer.id,
  ]);
  const account = await getAccount(t, userId, transfer.fromAccountId);
  return { transfer: toTransfer(row!), account: account! };
}

export async function createTransfer(
  userId: string,
  input: z.infer<typeof TransferInput>,
): Promise<TransferResult | Response> {
  const db = await getDb();
  const account = await getAccount(db, userId, input.fromAccountId);
  const payee = await db.one<PayeeRow>('SELECT * FROM bank_payees WHERE user_id = $1 AND id = $2', [
    userId,
    input.payeeId,
  ]);
  if (!account || !payee) {
    const fields: Record<string, string> = {};
    if (!account) fields.fromAccountId = 'Choose one of your accounts.';
    if (!payee) fields.payeeId = 'Choose one of your payees.';
    return apiError(422, 'validation_failed', 'Some fields are invalid.', fields);
  }
  if (input.amountCents > account.availableCents) return insufficient(account.availableCents);

  const id = newId('trf');
  if (input.amountCents > SECURITY_CODE_THRESHOLD_CENTS) {
    const code = numericCode(6);
    const expires = new Date(Date.now() + SECURITY_CODE_TTL_SECONDS * 1000);
    await db.tx(async (t) => {
      await t.query(
        `INSERT INTO bank_transfers (id, user_id, from_account_id, payee_id, payee_name, amount_cents, note, status,
           code_hash, code_expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'code_required', $8, $9)`,
        [
          id,
          userId,
          account.id,
          payee.id,
          payee.name,
          input.amountCents,
          input.note,
          sha256(`${id}:${code}`),
          expires,
        ],
      );
      await t.query(
        `INSERT INTO bank_notifications (id, user_id, transfer_id, title, body, deliver_at)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          newId('ntf'),
          userId,
          id,
          BANK_NAME,
          `Your security code is ${code}. Use it to approve your ${formatMoney(input.amountCents)} transfer to ` +
            `${payee.name}. It expires in 5 minutes. Never share this code.`,
          new Date(Date.now() + SECURITY_CODE_DELIVERY_MS),
        ],
      );
    });
    return {
      status: 'code_required',
      transferId: id,
      codeExpiresAt: expires.toISOString(),
      sentTo: PHONE_HINT,
    };
  }

  const result = await db
    .tx(async (t) => {
      await t.query(
        `INSERT INTO bank_transfers (id, user_id, from_account_id, payee_id, payee_name, amount_cents, note, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'completed')`,
        [id, userId, account.id, payee.id, payee.name, input.amountCents, input.note],
      );
      const settled = await settle(t, userId, {
        id,
        fromAccountId: account.id,
        payeeName: payee.name,
        amountCents: input.amountCents,
        note: input.note,
      });
      // Throwing rolls back the transfer row inserted above.
      if (settled instanceof Response) throw settled;
      return settled;
    })
    .catch((e: unknown) => {
      if (e instanceof Response) return e;
      throw e;
    });
  if (result instanceof Response) return result;
  return { status: 'completed', ...result };
}

export async function confirmTransfer(
  userId: string,
  id: string,
  code: string,
): Promise<{ status: 'completed'; transfer: TransferJson; account: AccountJson } | Response> {
  const db = await getDb();
  // Failed attempts must be saved even though the request fails, so errors are returned, not thrown.
  const result = await db.tx(
    async (t): Promise<{ transfer: TransferJson; account: AccountJson } | Response> => {
      const row = await t.one<TransferRow>(
        `${TRANSFER_SELECT} WHERE tr.user_id = $1 AND tr.id = $2 FOR UPDATE OF tr`,
        [userId, id],
      );
      if (!row) return notFound('Transfer');
      if (row.status === 'completed')
        return apiError(409, 'already_completed', 'This transfer has already been sent.');
      if (row.status === 'failed')
        return apiError(409, 'transfer_failed', 'This transfer was stopped. Start a new transfer.');
      if (!row.code_expires_at || new Date(row.code_expires_at).getTime() < Date.now()) {
        await t.query(`UPDATE bank_transfers SET status = 'failed', code_hash = NULL WHERE id = $1`, [id]);
        return apiError(410, 'code_expired', 'The security code has expired. Start the transfer again.');
      }
      if (!row.code_hash || !safeEqual(sha256(`${id}:${code}`), row.code_hash)) {
        const attempts = row.code_attempts + 1;
        if (attempts >= SECURITY_CODE_MAX_ATTEMPTS) {
          await t.query(
            `UPDATE bank_transfers SET code_attempts = $1, status = 'failed', code_hash = NULL WHERE id = $2`,
            [attempts, id],
          );
          return apiError(
            409,
            'too_many_attempts',
            'Too many incorrect codes. This transfer has been stopped.',
          );
        }
        await t.query('UPDATE bank_transfers SET code_attempts = $1 WHERE id = $2', [attempts, id]);
        const left = SECURITY_CODE_MAX_ATTEMPTS - attempts;
        const message = `That code is not right. ${left} ${left === 1 ? 'attempt' : 'attempts'} left.`;
        return apiError(422, 'invalid_code', message, { code: message });
      }
      const settled = await settle(t, userId, {
        id,
        fromAccountId: row.from_account_id,
        payeeName: row.payee_name,
        amountCents: row.amount_cents,
        note: row.note,
      });
      return settled;
    },
  );
  if (result instanceof Response) return result;
  return { status: 'completed', ...result };
}

export interface NotificationJson {
  id: string;
  transferId: string | null;
  title: string;
  body: string;
  deliveredAt: string;
}

/** Messages that have reached the simulated phone, newest first. */
export async function listNotifications(userId: string): Promise<NotificationJson[]> {
  const db = await getDb();
  const rows = await db.query<{
    id: string;
    transfer_id: string | null;
    title: string;
    body: string;
    deliver_at: Date;
  }>(
    `SELECT id, transfer_id, title, body, deliver_at FROM bank_notifications
     WHERE user_id = $1 AND deliver_at <= now() ORDER BY deliver_at DESC LIMIT 20`,
    [userId],
  );
  return rows.map((r) => ({
    id: r.id,
    transferId: r.transfer_id,
    title: r.title,
    body: r.body,
    deliveredAt: new Date(r.deliver_at).toISOString(),
  }));
}

/* ------------------------------------------------------------------ statements */

interface StatementRow {
  id: string;
  account_id: string;
  account_name: string;
  account_number: string;
  balance_cents: number;
  period: string;
  after_cents: number;
  in_cents: number;
  out_cents: number;
  n: number;
}

async function statementRows(userId: string, id?: string): Promise<StatementRow[]> {
  const db = await getDb();
  // Balances are worked out backwards from today's balance, so they stay right after new transfers.
  const rows = await db.query<Omit<StatementRow, 'after_cents' | 'in_cents' | 'out_cents' | 'n'>>(
    `SELECT s.id, s.account_id, s.period, a.name AS account_name, a.account_number, a.balance_cents
     FROM bank_statements s JOIN bank_accounts a ON a.id = s.account_id
     WHERE s.user_id = $1 ${id ? 'AND s.id = $2' : ''} ORDER BY s.period DESC`,
    id ? [userId, id] : [userId],
  );
  const out: StatementRow[] = [];
  for (const r of rows) {
    const { start, end } = periodBounds(r.period);
    const sums = await db.one<{ after_cents: number; in_cents: number; out_cents: number; n: number }>(
      `SELECT
         coalesce(sum(amount_cents) FILTER (WHERE posted_at >= $3), 0)::int AS after_cents,
         coalesce(sum(amount_cents) FILTER (WHERE posted_at >= $2 AND posted_at < $3 AND amount_cents > 0), 0)::int AS in_cents,
         coalesce(sum(amount_cents) FILTER (WHERE posted_at >= $2 AND posted_at < $3 AND amount_cents < 0), 0)::int AS out_cents,
         (count(*) FILTER (WHERE posted_at >= $2 AND posted_at < $3))::int AS n
       FROM bank_transactions WHERE user_id = $1 AND account_id = $4`,
      [userId, start, end, r.account_id],
    );
    out.push({ ...r, after_cents: 0, in_cents: 0, out_cents: 0, n: 0, ...sums });
  }
  return out;
}

const toStatement = (r: StatementRow): StatementJson => {
  const { start, end } = periodBounds(r.period);
  const closing = r.balance_cents - r.after_cents;
  return {
    id: r.id,
    accountId: r.account_id,
    accountName: r.account_name,
    accountNumber: r.account_number,
    period: r.period,
    periodStart: start.toISOString(),
    periodEnd: new Date(end.getTime() - 1).toISOString(),
    openingBalanceCents: closing - r.in_cents - r.out_cents,
    closingBalanceCents: closing,
    totalInCents: r.in_cents,
    totalOutCents: -r.out_cents,
    transactionCount: r.n,
  };
};

export async function listStatements(userId: string): Promise<StatementJson[]> {
  return (await statementRows(userId)).map(toStatement);
}

export async function getStatement(
  userId: string,
  id: string,
): Promise<{ statement: StatementJson; transactions: TransactionJson[] } | null> {
  const [row] = await statementRows(userId, id);
  if (!row) return null;
  const statement = toStatement(row);
  const db = await getDb();
  const { start, end } = periodBounds(row.period);
  const txns = await db.query<TransactionRow>(
    `SELECT ${TXN_COLUMNS} FROM bank_transactions t JOIN bank_accounts a ON a.id = t.account_id
     WHERE t.user_id = $1 AND t.account_id = $2 AND t.posted_at >= $3 AND t.posted_at < $4
     ORDER BY t.posted_at, t.id`,
    [userId, row.account_id, start, end],
  );
  return { statement, transactions: txns.map(toTransaction) };
}

/* ------------------------------------------------------------------ cards */

interface CardRow {
  id: string;
  account_id: string;
  name: string;
  last4: string;
  expires: string;
  frozen: boolean;
  spending_limit_cents: number;
}

const toCard = (r: CardRow): CardJson => ({
  id: r.id,
  accountId: r.account_id,
  name: r.name,
  last4: r.last4,
  expires: r.expires,
  frozen: r.frozen,
  spendingLimitCents: r.spending_limit_cents,
});

export async function listCards(userId: string): Promise<CardJson[]> {
  const db = await getDb();
  const rows = await db.query<CardRow>('SELECT * FROM bank_cards WHERE user_id = $1 ORDER BY id', [userId]);
  return rows.map(toCard);
}

export const CardPatch = z
  .object({
    frozen: z.boolean({ error: 'Send true or false.' }).optional(),
    spendingLimitCents: z
      .number({ error: 'Send the limit in cents, as a whole number.' })
      .int('Send the limit in cents, as a whole number.')
      .min(CARD_LIMIT_MIN_CENTS, `The lowest limit is ${formatMoney(CARD_LIMIT_MIN_CENTS)}.`)
      .max(CARD_LIMIT_MAX_CENTS, `The highest limit is ${formatMoney(CARD_LIMIT_MAX_CENTS)}.`)
      .refine((n) => n % CARD_LIMIT_STEP_CENTS === 0, `Use steps of ${formatMoney(CARD_LIMIT_STEP_CENTS)}.`)
      .optional(),
  })
  .refine((p) => p.frozen !== undefined || p.spendingLimitCents !== undefined, {
    message: 'Send `frozen`, `spendingLimitCents` or both.',
  });

export async function updateCard(
  userId: string,
  id: string,
  patch: z.infer<typeof CardPatch>,
): Promise<CardJson | null> {
  const db = await getDb();
  const row = await db.one<CardRow>(
    `UPDATE bank_cards SET frozen = coalesce($3, frozen), spending_limit_cents = coalesce($4, spending_limit_cents),
       updated_at = now()
     WHERE user_id = $1 AND id = $2 RETURNING *`,
    [userId, id, patch.frozen ?? null, patch.spendingLimitCents ?? null],
  );
  return row ? toCard(row) : null;
}
