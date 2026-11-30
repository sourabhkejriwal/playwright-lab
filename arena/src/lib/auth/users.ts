import { getDb } from '../db';

/** The signed-in user as the app sees it. Never includes hashes or secrets. */
export interface User {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  totpEnabled: boolean;
  emailOtpEnabled: boolean;
  /** A shared demo account with published credentials (see src/lib/auth/demo.ts). */
  isDemo: boolean;
  createdAt: string;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  email_verified_at: Date | null;
  totp_secret_enc: string | null;
  totp_enabled_at: Date | null;
  email_otp_enabled_at: Date | null;
  is_demo: boolean;
  locked_at: Date | null;
  created_at: Date;
}

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    emailVerified: !!row.email_verified_at,
    totpEnabled: !!row.totp_enabled_at,
    emailOtpEnabled: !!row.email_otp_enabled_at,
    isDemo: !!row.is_demo,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function findUserByEmail(email: string): Promise<UserRow | undefined> {
  const db = await getDb();
  return db.one<UserRow>('SELECT * FROM users WHERE email = $1', [normalizeEmail(email)]);
}

export async function findUserById(id: string): Promise<UserRow | undefined> {
  const db = await getDb();
  return db.one<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
}
