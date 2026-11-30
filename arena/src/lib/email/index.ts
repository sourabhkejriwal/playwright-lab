/**
 * Outgoing email. Every message is stored in the `emails` table first, then delivered:
 *   - `…@inbox.test`  never leaves the server; it is readable in the public test inbox (/inbox).
 *   - anything else   goes out through Resend's HTTP API when RESEND_API_KEY is set, otherwise it is only stored
 *                     (and logged, with the body in development only).
 * Sending never throws: a failure is recorded on the row and reported in the result, so the caller can show
 * a friendly error where it matters.
 */
import { getDb } from '../db';
import { newId } from '../crypto';
import { isTestInboxAddress } from './inbox';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  userId?: string | null;
}

export type EmailStatus = 'stored' | 'sent' | 'failed';

export interface SendResult {
  id: string | null;
  status: EmailStatus;
  /** True when the message reached its destination (the test inbox, the provider, or local storage). */
  ok: boolean;
  error?: string;
}

const DEFAULT_FROM = 'Practice Arena <onboarding@resend.dev>';
const isProduction = (): boolean => process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

async function deliverWithResend(message: OutgoingEmail, apiKey: string): Promise<{ id: string }> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || DEFAULT_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${body.message ?? 'unknown error'}`);
  return { id: body.id ?? '' };
}

/** Old test-inbox mail is pruned now and then, so the public inbox doesn't grow forever. */
async function pruneOldMail(): Promise<void> {
  if (Math.random() > 0.05) return;
  const db = await getDb();
  await db.query("DELETE FROM emails WHERE created_at < now() - interval '7 days'");
}

export async function sendEmail(message: OutgoingEmail): Promise<SendResult> {
  const to = message.to.trim().toLowerCase();
  const testInbox = isTestInboxAddress(to);
  const apiKey = process.env.RESEND_API_KEY;
  let id: string | null = null;

  try {
    const db = await getDb();
    id = newId('eml');
    await db.query(
      `INSERT INTO emails (id, user_id, to_address, subject, text_body, html_body, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'stored')`,
      [id, message.userId ?? null, to, message.subject, message.text, message.html ?? null],
    );
    await pruneOldMail();
  } catch (error) {
    console.error('[email] could not store a message', error);
    return { id: null, status: 'failed', ok: false, error: 'storage_failed' };
  }

  if (testInbox) return { id, status: 'stored', ok: true };

  if (!apiKey) {
    // No provider: the message stays in the database only. Never log bodies (they hold codes) in production.
    if (isProduction()) console.info(`[email] stored (no RESEND_API_KEY): "${message.subject}"`);
    else console.info(`[email] to ${to}: ${message.subject}\n${message.text}`);
    return { id, status: 'stored', ok: true };
  }

  const db = await getDb();
  try {
    const { id: providerId } = await deliverWithResend({ ...message, to }, apiKey);
    await db.query(`UPDATE emails SET status = 'sent', provider_id = $2 WHERE id = $1`, [id, providerId]);
    return { id, status: 'sent', ok: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`[email] delivery failed: ${reason}`);
    await db
      .query(`UPDATE emails SET status = 'failed', error = $2 WHERE id = $1`, [id, reason.slice(0, 500)])
      .catch(() => undefined);
    return { id, status: 'failed', ok: false, error: 'delivery_failed' };
  }
}

export { isTestInboxAddress } from './inbox';
