/**
 * Database access. Production uses Postgres through `pg` (Neon, Supabase or any Postgres) when
 * DATABASE_URL is set. Without it the app runs on PGlite, an in-process Postgres: in memory by default,
 * or on disk when PGLITE_DIR is set. Both speak the same SQL, so app code never branches on the driver.
 *
 * Conventions for SQL in this app:
 * - Money is an `integer` number of cents (never float/numeric), ids are `text` from `newId()`.
 * - Use `timestamptz`, `boolean`, `jsonb`, `text`, `integer`. Avoid `bigint`/`numeric`: the drivers
 *   return them as strings.
 * - Every row a practice app owns has a `user_id` column, so each account gets its own sandbox.
 */
import { runMigrations } from './migrate';
import { ensureDemoAccounts } from '../auth/demo';

export type Row = Record<string, unknown>;

export interface Db {
  /** Runs one statement and returns its rows. Use $1, $2… placeholders. */
  query<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
  /** The first row, or undefined. */
  one<T = Row>(text: string, params?: unknown[]): Promise<T | undefined>;
  /** Runs a script of several statements with no parameters (migrations, seeds). */
  exec(sql: string): Promise<void>;
  /** Runs `fn` in a transaction: commits when it resolves, rolls back when it throws. */
  tx<R>(fn: (db: Db) => Promise<R>): Promise<R>;
}

type Querier = (text: string, params?: unknown[]) => Promise<Row[]>;

function wrap(run: Querier, exec: Db['exec'], tx: Db['tx']): Db {
  return {
    query: (text, params) => run(text, params) as never,
    one: async (text, params) => ((await run(text, params))[0] as never) ?? undefined,
    exec,
    tx,
  };
}

async function createPg(url: string): Promise<Db> {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000 });
  if (process.env.VERCEL) {
    // Lets Vercel close idle clients before a function instance is suspended.
    const { attachDatabasePool } = await import('@vercel/functions');
    attachDatabasePool(pool);
  }
  const run: Querier = async (text, params) => (await pool.query(text, params as unknown[])).rows;
  // A query with no parameters uses the simple protocol, which accepts several statements.
  const exec: Db['exec'] = async (sql) => void (await pool.query(sql));
  const tx: Db['tx'] = async (fn) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inner = wrap(
        async (t, p) => (await client.query(t, p as unknown[])).rows,
        async (sql) => void (await client.query(sql)),
        (f) => f(inner),
      );
      const result = await fn(inner);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  };
  return wrap(run, exec, tx);
}

async function createPglite(): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite(process.env.PGLITE_DIR || undefined);
  await pg.waitReady;
  const run: Querier = async (text, params) => (await pg.query<Row>(text, params as unknown[])).rows;
  const exec: Db['exec'] = async (sql) => void (await pg.exec(sql));
  // PGlite has one connection, so a transaction must not interleave with other queries.
  let queue: Promise<unknown> = Promise.resolve();
  const tx: Db['tx'] = (fn) => {
    const next = queue.then(() =>
      pg.transaction(async (t) => {
        const inner = wrap(
          async (q, p) => (await t.query<Row>(q, p as unknown[])).rows,
          async (sql) => void (await t.exec(sql)),
          (f) => f(inner),
        );
        return fn(inner);
      }),
    );
    queue = next.catch(() => undefined);
    return next;
  };
  return wrap(run, exec, tx);
}

/** True when no DATABASE_URL is set and data lives only in this server process. */
export const isEphemeralDb = (): boolean => !process.env.DATABASE_URL;

const globalForDb = globalThis as unknown as { __arenaDb?: Promise<Db> };

/** The shared database handle, created and migrated on first use. */
export function getDb(): Promise<Db> {
  globalForDb.__arenaDb ??= (async () => {
    const url = process.env.DATABASE_URL;
    const db = url ? await createPg(url) : await createPglite();
    await runMigrations(db, !!url);
    await ensureDemoAccounts(db);
    return db;
  })().catch((error) => {
    globalForDb.__arenaDb = undefined;
    throw error;
  });
  return globalForDb.__arenaDb;
}
