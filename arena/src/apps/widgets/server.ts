/** Server logic for the Widget Lab, shared by its pages and APIs. */
import { createHash } from 'node:crypto';
import { getDb } from '~/lib/db';
import { FLAKY_FAILURES, JOB_DONE_MS, JOB_QUEUED_MS } from './limits';

/** Wipes everything the Widget Lab stores for one user. There are no defaults to re-seed. */
export async function resetWidgets(userId: string): Promise<void> {
  const db = await getDb();
  await db.tx(async (tx) => {
    await tx.query('DELETE FROM widgets_uploads WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM widgets_flaky_calls WHERE user_id = $1', [userId]);
    await tx.query('DELETE FROM widgets_jobs WHERE user_id = $1', [userId]);
  });
}

// ---------------------------------------------------------------- uploads

export interface UploadRow {
  id: string;
  name: string;
  size: number;
  sha256: string;
  lines: number;
  content_type: string;
  created_at: Date;
}

export interface Upload {
  id: string;
  name: string;
  size: number;
  sha256: string;
  lines: number;
  contentType: string;
  createdAt: string;
}

export const toUpload = (r: UploadRow): Upload => ({
  id: r.id,
  name: r.name,
  size: r.size,
  sha256: r.sha256,
  lines: r.lines,
  contentType: r.content_type,
  createdAt: new Date(r.created_at).toISOString(),
});

/** Lines of text, not counting a final newline: "a\nb\n" has 2. */
export function countLines(bytes: Uint8Array): number {
  const text = new TextDecoder().decode(bytes);
  if (text === '') return 0;
  const parts = text.split(/\r\n|\r|\n/);
  return parts[parts.length - 1] === '' ? parts.length - 1 : parts.length;
}

export const sha256Hex = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

// ---------------------------------------------------------------- flaky endpoint

/** Counts a call for (user, key) and returns which call this was: 1, 2, 3… */
export async function countFlakyCall(userId: string, key: string): Promise<number> {
  const db = await getDb();
  const row = await db.one<{ calls: number }>(
    `INSERT INTO widgets_flaky_calls (user_id, key, calls) VALUES ($1, $2, 1)
     ON CONFLICT (user_id, key) DO UPDATE SET calls = widgets_flaky_calls.calls + 1
     RETURNING calls`,
    [userId, key],
  );
  return row?.calls ?? 1;
}

export const flakyShouldFail = (attempt: number): boolean => attempt <= FLAKY_FAILURES;

export const exchangeRates = {
  base: 'EUR',
  asOf: '2026-01-15',
  rates: { USD: 1.0842, GBP: 0.8517, JPY: 162.38, CHF: 0.9411 },
};

// ---------------------------------------------------------------- export jobs

export type JobStatus = 'queued' | 'running' | 'done';

export interface Job {
  id: string;
  dataset: string;
  status: JobStatus;
  progress: number;
  createdAt: string;
  downloadUrl: string | null;
}

/** queued for the first second, running with a rising percentage until 4 s, then done. */
export function jobState(elapsedMs: number): { status: JobStatus; progress: number } {
  if (elapsedMs < JOB_QUEUED_MS) return { status: 'queued', progress: 0 };
  if (elapsedMs < JOB_DONE_MS) {
    const pct = Math.floor(((elapsedMs - JOB_QUEUED_MS) / (JOB_DONE_MS - JOB_QUEUED_MS)) * 100);
    return { status: 'running', progress: Math.min(99, Math.max(1, pct)) };
  }
  return { status: 'done', progress: 100 };
}

interface JobRow {
  id: string;
  dataset: string;
  created_at: Date;
  elapsed_ms: number;
}

export async function findJob(userId: string, id: string): Promise<Job | undefined> {
  const db = await getDb();
  // The database's clock measures the age, so every server instance agrees on the status.
  const row = await db.one<JobRow>(
    `SELECT id, dataset, created_at,
            (extract(epoch FROM (now() - created_at)) * 1000)::integer AS elapsed_ms
       FROM widgets_jobs WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  if (!row) return undefined;
  const state = jobState(row.elapsed_ms);
  return {
    id: row.id,
    dataset: row.dataset,
    ...state,
    createdAt: new Date(row.created_at).toISOString(),
    downloadUrl: state.status === 'done' ? `/api/widgets/jobs/${row.id}/download` : null,
  };
}

// ---------------------------------------------------------------- generated files

const csv = (rows: (string | number)[][]): string =>
  rows
    .map((r) => r.map((c) => (/[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(','))
    .join('\n') + '\n';

export const contacts = [
  { name: 'Ada Lovelace', email: 'ada@example.test', company: 'Analytical Engines', city: 'London' },
  { name: 'Grace Hopper', email: 'grace@example.test', company: 'Compiler Works', city: 'Arlington' },
  { name: 'Alan Turing', email: 'alan@example.test', company: 'Bletchley Labs', city: 'Manchester' },
  { name: 'Katherine Johnson', email: 'katherine@example.test', company: 'Orbital Maths', city: 'Hampton' },
  { name: 'Linus Torvalds', email: 'linus@example.test', company: 'Kernel & Co', city: 'Portland' },
];

export const orders = Array.from({ length: 12 }, (_, i) => ({
  id: `ORD-${1001 + i}`,
  customer: contacts[i % contacts.length]!.name,
  totalCents: 1250 + i * 375,
  status: i % 4 === 3 ? 'refunded' : 'paid',
}));

/** UTC calendar date, e.g. 2026-11-30, used in the notes file's name. */
export const utcDate = (d = new Date()): string => d.toISOString().slice(0, 10);

export interface GeneratedFile {
  filename: string;
  contentType: string;
  body: string;
}

export function generatedFile(kind: string, email: string): GeneratedFile | undefined {
  switch (kind) {
    case 'contacts':
      return {
        filename: 'contacts.csv',
        contentType: 'text/csv; charset=utf-8',
        body: csv([
          ['name', 'email', 'company', 'city'],
          ...contacts.map((c) => [c.name, c.email, c.company, c.city]),
        ]),
      };
    case 'settings':
      return {
        filename: 'settings-export.json',
        contentType: 'application/json; charset=utf-8',
        body:
          JSON.stringify(
            {
              app: 'Widget Lab',
              version: 2,
              account: email,
              settings: {
                theme: 'light',
                language: 'en-GB',
                timezone: 'Europe/London',
                notifications: { email: true, sms: false },
              },
            },
            null,
            2,
          ) + '\n',
      };
    case 'notes': {
      const date = utcDate();
      return {
        filename: `meeting-notes-${date}.txt`,
        contentType: 'text/plain; charset=utf-8',
        body: `Meeting notes, ${date}\n\n- Ship the upload validation\n- Review the flaky export job\n- Next sync: Thursday\n`,
      };
    }
    case 'annual-report':
      return {
        filename: 'annual-report.csv',
        contentType: 'text/csv; charset=utf-8',
        body: csv([
          ['quarter', 'revenue_cents', 'orders'],
          ['Q1', 1842000, 311],
          ['Q2', 2015500, 342],
          ['Q3', 1977250, 336],
          ['Q4', 2460900, 401],
        ]),
      };
    default:
      return undefined;
  }
}

export function ordersCsv(): string {
  return csv([
    ['order_id', 'customer', 'total_cents', 'status'],
    ...orders.map((o) => [o.id, o.customer, o.totalCents, o.status]),
  ]);
}

/** A file response the browser saves instead of showing. */
export function attachment(file: GeneratedFile): Response {
  return new Response(file.body, {
    headers: {
      'content-type': file.contentType,
      'content-disposition': `attachment; filename="${file.filename}"`,
      'cache-control': 'no-store',
    },
  });
}

// ---------------------------------------------------------------- waiting page

export const inventory = [
  { sku: 'KB-104', name: 'Mechanical keyboard', stock: 42 },
  { sku: 'MS-220', name: 'Wireless mouse', stock: 7 },
  { sku: 'HB-310', name: 'USB-C hub', stock: 0 },
  { sku: 'MN-270', name: '27-inch monitor', stock: 15 },
];
