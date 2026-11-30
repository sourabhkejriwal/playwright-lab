import { getDb } from './db';

export async function solvedSlugs(userId: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.query<{ slug: string }>('SELECT slug FROM challenge_progress WHERE user_id = $1', [
    userId,
  ]);
  return new Set(rows.map((r) => r.slug));
}

export async function setSolved(userId: string, slug: string, solved: boolean): Promise<void> {
  const db = await getDb();
  if (solved) {
    await db.query('INSERT INTO challenge_progress (user_id, slug) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
      userId,
      slug,
    ]);
  } else {
    await db.query('DELETE FROM challenge_progress WHERE user_id = $1 AND slug = $2', [userId, slug]);
  }
}
