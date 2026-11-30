import type { Db } from './index';

/**
 * Migrations are plain SQL files in src/db/migrations, applied once each in file-name order and recorded
 * in schema_migrations. Number ranges keep features apart: 0001–0099 core, 0100 auth, 0200 bank,
 * 0300 shop, 0400 board, 0500 widgets. Never edit a migration that has shipped; add a new file.
 */
const files = import.meta.glob<string>('../../db/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const migrations = Object.entries(files)
  .map(([path, sql]) => ({
    name: path
      .split('/')
      .pop()!
      .replace(/\.sql$/, ''),
    sql,
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export async function runMigrations(db: Db, shared: boolean): Promise<void> {
  await db.query(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
  );
  await db.tx(async (tx) => {
    // Several serverless instances can cold-start at once; the lock makes one of them do the work.
    if (shared) await tx.query('SELECT pg_advisory_xact_lock(4242001)');
    const done = new Set(
      (await tx.query<{ name: string }>('SELECT name FROM schema_migrations')).map((r) => r.name),
    );
    for (const m of migrations) {
      if (done.has(m.name)) continue;
      await tx.exec(m.sql);
      await tx.query('INSERT INTO schema_migrations (name) VALUES ($1)', [m.name]);
    }
  });
}
