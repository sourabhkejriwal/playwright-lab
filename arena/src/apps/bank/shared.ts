/**
 * Tidepool Bank: code shared by the server, the pages and the islands. Nothing here touches the database,
 * so islands can import it.
 */
export const BANK_NAME = 'Tidepool Bank';

/** Transfers above this many cents need a security code sent to the customer's phone. */
export const SECURITY_CODE_THRESHOLD_CENTS = 100_000;
export const SECURITY_CODE_TTL_SECONDS = 300;
export const SECURITY_CODE_MAX_ATTEMPTS = 3;
/** How long the simulated phone takes to receive the code. */
export const SECURITY_CODE_DELIVERY_MS = 2_000;
/** The largest single transfer the bank allows. */
export const MAX_TRANSFER_CENTS = 2_500_000;

/** Card spending limit range (cents) and the slider's step. */
export const CARD_LIMIT_MIN_CENTS = 10_000;
export const CARD_LIMIT_MAX_CENTS = 500_000;
export const CARD_LIMIT_STEP_CENTS = 5_000;

/** Sort codes of the (fictional) banks a payee can be with. */
export const ROUTING_CODES = [
  { code: '20-41-77', bank: 'Tidepool Bank' },
  { code: '31-08-52', bank: 'Kelpstone Credit Union' },
  { code: '44-19-63', bank: 'Birchrow Savings' },
  { code: '58-72-04', bank: 'Ormond Mutual' },
] as const;
export type RoutingCode = (typeof ROUTING_CODES)[number]['code'];
export const routingCodes = ROUTING_CODES.map((r) => r.code) as [RoutingCode, ...RoutingCode[]];

export function bankForRouting(code: string): string {
  return ROUTING_CODES.find((r) => r.code === code)?.bank ?? 'Unknown bank';
}

const WEIGHTS = [8, 7, 6, 5, 4, 3, 2];

/**
 * Account numbers are 8 digits; the last one is a mod-11 check digit over the first seven
 * (weights 8…2, check = (11 − sum mod 11) mod 11; a result of 10 means no valid number has that prefix).
 */
export function checkDigit(first7: string): number | null {
  const sum = [...first7].reduce((acc, d, i) => acc + Number(d) * WEIGHTS[i]!, 0);
  const check = (11 - (sum % 11)) % 11;
  return check === 10 ? null : check;
}

export function isValidAccountNumber(value: string): boolean {
  if (!/^\d{8}$/.test(value)) return false;
  return checkDigit(value.slice(0, 7)) === Number(value[7]);
}

/** Why an account number is invalid, or null when it's fine. */
export function accountNumberError(value: string): string | null {
  if (!value) return 'Enter the account number.';
  if (!/^\d+$/.test(value)) return 'Use digits only.';
  if (value.length !== 8) return 'Account numbers have 8 digits.';
  if (!isValidAccountNumber(value)) return 'This account number is not valid. Check it and try again.';
  return null;
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** 123456 → "$1,234.56" (always positive). */
export function formatMoney(cents: number): string {
  return usd.format(Math.abs(cents) / 100);
}

/** Signed form for transaction amounts: "-$58.00", "+$2,480.00". */
export function formatSigned(cents: number): string {
  return `${cents < 0 ? '-' : '+'}${formatMoney(cents)}`;
}

/** "250", "250.5", "1,250.50" → cents, or null when it isn't a positive amount with at most 2 decimals. */
export function parseAmount(input: string): number | null {
  const clean = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, frac = ''] = clean.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

/** The validation message for an amount field, or null when it is valid. */
export function amountError(input: string, availableCents: number | null): string | null {
  const clean = input.trim().replace(/^\$/, '').replace(/,/g, '');
  if (!clean) return 'Enter an amount.';
  if (!/^-?\d*(\.\d*)?$/.test(clean) || clean === '.' || clean === '-')
    return 'Enter the amount as a number, like 25.00.';
  if (/\.\d{3,}$/.test(clean)) return 'Use at most 2 decimal places.';
  const cents = parseAmount(clean);
  if (cents === null || cents <= 0) return 'Enter an amount greater than $0.00.';
  if (cents > MAX_TRANSFER_CENTS)
    return `The most you can send at once is ${formatMoney(MAX_TRANSFER_CENTS)}.`;
  if (availableCents !== null && cents > availableCents)
    return `Insufficient funds: only ${formatMoney(availableCents)} is available.`;
  return null;
}

/** "40218821" → "••8821". */
export function maskAccount(number: string): string {
  return `••${number.slice(-4)}`;
}

const dateFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});
const dateTimeFmt = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'UTC',
});
const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Dates are shown in UTC so the server and every browser agree: "Oct 4, 2026". */
export const formatDate = (iso: string): string => dateFmt.format(new Date(iso));
export const formatDateTime = (iso: string): string => `${dateTimeFmt.format(new Date(iso))} UTC`;
/** "2026-10" → "October 2026". */
export const formatPeriod = (period: string): string => monthFmt.format(new Date(`${period}-01T00:00:00Z`));

/* JSON shapes returned by the API (and passed to islands). */
export interface AccountJson {
  id: string;
  kind: 'checking' | 'savings';
  name: string;
  accountNumber: string;
  balanceCents: number;
  availableCents: number;
}

export interface TransactionJson {
  id: string;
  accountId: string;
  accountName: string;
  postedAt: string;
  description: string;
  category: string;
  type: 'debit' | 'credit';
  amountCents: number;
  note: string | null;
  transferId: string | null;
}

export interface PayeeJson {
  id: string;
  name: string;
  accountNumber: string;
  routingCode: string;
  bankName: string;
  nickname: string | null;
  createdAt: string;
}

export interface TransferJson {
  id: string;
  reference: string | null;
  status: 'code_required' | 'completed' | 'failed';
  fromAccountId: string;
  fromAccountName: string;
  payeeId: string | null;
  payeeName: string;
  amountCents: number;
  note: string | null;
  createdAt: string;
  completedAt: string | null;
  codeExpiresAt: string | null;
}

export interface CardJson {
  id: string;
  accountId: string;
  name: string;
  last4: string;
  expires: string;
  frozen: boolean;
  spendingLimitCents: number;
}

export interface StatementJson {
  id: string;
  accountId: string;
  accountName: string;
  accountNumber: string;
  period: string;
  periodStart: string;
  periodEnd: string;
  openingBalanceCents: number;
  closingBalanceCents: number;
  totalInCents: number;
  totalOutCents: number;
  transactionCount: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
