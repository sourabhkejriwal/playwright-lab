import type { APIRoute } from 'astro';
import { json } from '~/lib/http';
import { listInbox } from '~/lib/email/inbox';
import { inboxRequest } from '~/lib/email/inbox-api';

/**
 * GET /api/inbox/{address}?subject=… → 200 { messages: [{ id, subject, text, html, createdAt }] }, newest first
 * (at most 50). Public, no sign-in: only for @inbox.test addresses (400 inbox_not_public otherwise).
 */
export const GET: APIRoute = async ({ params, url }) => {
  const req = inboxRequest(params.address, url);
  if ('response' in req) return req.response;
  const messages = await listInbox(req.address, { subject: req.subject });
  return json({
    messages: messages.map(({ id, subject, text, html, createdAt }) => ({
      id,
      subject,
      text,
      html,
      createdAt,
    })),
  });
};
