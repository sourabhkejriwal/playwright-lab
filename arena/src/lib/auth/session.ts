import type { AstroCookies } from 'astro';
import { getDb } from '../db';
import { newId, randomToken, sha256 } from '../crypto';
import { toUser, type User, type UserRow } from './users';

export const SESSION_COOKIE = 'arena_session';
const SESSION_DAYS = 14;

// Secure cookies on Vercel, which is always HTTPS. A local `pnpm start` serves plain http://localhost, where
// Playwright's API client won't send Secure cookies.
const secure = (): boolean => !!process.env.VERCEL && !process.env.ARENA_INSECURE_COOKIES;

/** Creates a session row and sets the httpOnly cookie that carries its token. */
export async function startSession(
  cookies: AstroCookies,
  userId: string,
  userAgent?: string | null,
): Promise<void> {
  const db = await getDb();
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.query(
    'INSERT INTO sessions (id, token_hash, user_id, user_agent, expires_at) VALUES ($1, $2, $3, $4, $5)',
    [newId('ses'), sha256(token), userId, userAgent?.slice(0, 300) ?? null, expires],
  );
  cookies.set(SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(),
    expires,
  });
}

export async function endSession(cookies: AstroCookies): Promise<void> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
  }
  cookies.delete(SESSION_COOKIE, { path: '/' });
}

/** Signs the user out everywhere (after a password change or reset). */
export async function endAllSessions(userId: string): Promise<void> {
  const db = await getDb();
  await db.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
}

export async function userFromSessionToken(token: string): Promise<User | null> {
  const db = await getDb();
  const row = await db.one<UserRow>(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  return row ? toUser(row) : null;
}

export async function userFromApiToken(token: string): Promise<User | null> {
  const db = await getDb();
  const row = await db.one<UserRow & { token_id: string }>(
    `SELECT u.*, t.id AS token_id FROM api_tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = $1`,
    [sha256(token)],
  );
  if (!row) return null;
  await db.query('UPDATE api_tokens SET last_used_at = now() WHERE id = $1', [row.token_id]);
  return toUser(row);
}
