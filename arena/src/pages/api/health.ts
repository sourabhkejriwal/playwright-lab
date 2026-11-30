import type { APIRoute } from 'astro';
import { getDb, isEphemeralDb } from '~/lib/db';
import { json } from '~/lib/http';

/** GET /api/health → { ok, database: 'postgres' | 'pglite' }. Also used as the test server's readiness probe. */
export const GET: APIRoute = async () => {
  const db = await getDb();
  await db.query('SELECT 1');
  return json({ ok: true, database: isEphemeralDb() ? 'pglite' : 'postgres' });
};
