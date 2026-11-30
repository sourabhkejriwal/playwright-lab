import type { APIRoute } from 'astro';
import { json, notFound } from '~/lib/http';
import { listInbox } from '~/lib/email/inbox';
import { inboxRequest } from '~/lib/email/inbox-api';

/**
 * GET /api/inbox/{address}/latest?subject=… → 200 { id, subject, text, html, createdAt } for the newest
 * message (optionally whose subject contains `subject`), or 404 when there is none yet.
 */
export const GET: APIRoute = async ({ params, url }) => {
  const req = inboxRequest(params.address, url);
  if ('response' in req) return req.response;
  const [latest] = await listInbox(req.address, { subject: req.subject, limit: 1 });
  if (!latest) return notFound('Message');
  const { id, subject, text, html, createdAt } = latest;
  return json({ id, subject, text, html, createdAt });
};
