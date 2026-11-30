/**
 * The public test inbox: mail to `…@inbox.test` is never delivered anywhere and anyone can read it, so tests
 * can pick up one-time codes and links. Mail to any other address is never exposed here.
 */
import { getDb } from '../db';

export const TEST_INBOX_DOMAIN = 'inbox.test';
const TEST_ADDRESS = /^[a-z0-9._+-]{1,64}@inbox\.test$/;

export function normalizeAddress(address: string): string {
  return address.trim().toLowerCase();
}

/** An address from a route param, which may still be URL-encoded (`me%40inbox.test`). */
export function addressFromParam(raw: string | undefined): string {
  let address = raw ?? '';
  try {
    address = decodeURIComponent(address);
  } catch {
    // A stray '%': validate it as it is.
  }
  return normalizeAddress(address);
}

/** The inbox page of an address, with `@` left readable. */
export const inboxPath = (address: string): string =>
  `/inbox/${encodeURIComponent(address).replace(/%40/g, '@')}`;

export function isTestInboxAddress(address: string): boolean {
  return TEST_ADDRESS.test(normalizeAddress(address));
}

export interface InboxMessage {
  id: string;
  to: string;
  subject: string;
  text: string;
  html: string | null;
  createdAt: string;
}

interface EmailRow {
  id: string;
  to_address: string;
  subject: string;
  text_body: string;
  html_body: string | null;
  created_at: Date;
}

const toMessage = (r: EmailRow): InboxMessage => ({
  id: r.id,
  to: r.to_address,
  subject: r.subject,
  text: r.text_body,
  html: r.html_body,
  createdAt: new Date(r.created_at).toISOString(),
});

/** Newest first. Only call with an address that passed isTestInboxAddress(). */
export async function listInbox(address: string, options: { subject?: string; limit?: number } = {}) {
  const to = normalizeAddress(address);
  if (!isTestInboxAddress(to)) return [];
  const db = await getDb();
  const rows = await db.query<EmailRow>(
    `SELECT id, to_address, subject, text_body, html_body, created_at FROM emails
     WHERE to_address = $1 AND ($2::text IS NULL OR strpos(lower(subject), lower($2::text)) > 0)
     ORDER BY created_at DESC, id DESC LIMIT $3`,
    [to, options.subject || null, Math.min(options.limit ?? 50, 50)],
  );
  return rows.map(toMessage);
}

export async function getInboxMessage(address: string, id: string): Promise<InboxMessage | undefined> {
  const to = normalizeAddress(address);
  if (!isTestInboxAddress(to)) return undefined;
  const db = await getDb();
  const row = await db.one<EmailRow>(
    `SELECT id, to_address, subject, text_body, html_body, created_at FROM emails WHERE to_address = $1 AND id = $2`,
    [to, id],
  );
  return row ? toMessage(row) : undefined;
}
