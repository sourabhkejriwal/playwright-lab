/**
 * Personal API tokens: `Authorization: Bearer arena_…` (checked in src/middleware.ts against sha256(token)).
 * The token is shown once, when it is created; only its hash is stored.
 */
import { getDb } from '../db';
import { newId, randomToken, sha256 } from '../crypto';

export const MAX_TOKENS_PER_USER = 25;
export const TOKEN_PREFIX = 'arena_';

export interface ApiTokenInfo {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

interface TokenRow {
  id: string;
  name: string;
  created_at: Date;
  last_used_at: Date | null;
}

const toInfo = (r: TokenRow): ApiTokenInfo => ({
  id: r.id,
  name: r.name,
  createdAt: new Date(r.created_at).toISOString(),
  lastUsedAt: r.last_used_at ? new Date(r.last_used_at).toISOString() : null,
});

export async function listApiTokens(
  userId: string,
  page = 1,
  pageSize = 50,
): Promise<{ items: ApiTokenInfo[]; total: number }> {
  const db = await getDb();
  const rows = await db.query<TokenRow>(
    `SELECT id, name, created_at, last_used_at FROM api_tokens WHERE user_id = $1
     ORDER BY created_at DESC, id DESC LIMIT $2 OFFSET $3`,
    [userId, pageSize, (page - 1) * pageSize],
  );
  const count = await db.one<{ n: number }>(
    'SELECT count(*)::integer AS n FROM api_tokens WHERE user_id = $1',
    [userId],
  );
  return { items: rows.map(toInfo), total: count?.n ?? 0 };
}

export async function countApiTokens(userId: string): Promise<number> {
  const db = await getDb();
  const row = await db.one<{ n: number }>(
    'SELECT count(*)::integer AS n FROM api_tokens WHERE user_id = $1',
    [userId],
  );
  return row?.n ?? 0;
}

export async function createApiToken(
  userId: string,
  name: string,
): Promise<ApiTokenInfo & { token: string }> {
  const token = `${TOKEN_PREFIX}${randomToken(24)}`;
  const db = await getDb();
  const row = await db.one<TokenRow>(
    `INSERT INTO api_tokens (id, token_hash, user_id, name) VALUES ($1, $2, $3, $4)
     RETURNING id, name, created_at, last_used_at`,
    [newId('tok'), sha256(token), userId, name],
  );
  return { ...toInfo(row!), token };
}

/** Revokes one of the user's own tokens. False when the id is unknown or belongs to someone else. */
export async function revokeApiToken(userId: string, id: string): Promise<boolean> {
  const db = await getDb();
  const row = await db.one('DELETE FROM api_tokens WHERE id = $1 AND user_id = $2 RETURNING id', [
    id,
    userId,
  ]);
  return !!row;
}
