import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { requireSessionUser } from '~/lib/auth/account';
import { countApiTokens, createApiToken, listApiTokens, MAX_TOKENS_PER_USER } from '~/lib/auth/api-tokens';

const Query = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** GET /api/tokens?page=1&pageSize=20 → 200 { items: [{ id, name, createdAt, lastUsedAt }], page, pageSize, total }. */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const query = Query.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success) {
    return apiError(422, 'validation_failed', 'Some query parameters are invalid.', {
      [String(query.error.issues[0]?.path[0] ?? '_')]: query.error.issues[0]?.message ?? 'Invalid value.',
    });
  }
  const { page, pageSize } = query.data;
  const { items, total } = await listApiTokens(user.id, page, pageSize);
  return json({ items, page, pageSize, total });
};

const Body = z.object({
  name: z.string().trim().min(1, 'Give the token a name.').max(60, 'Name must be at most 60 characters.'),
});

/**
 * POST /api/tokens { name } → 201 { id, name, createdAt, lastUsedAt, token }. `token` is shown only here.
 * Needs a browser session (an API token can't create more tokens).
 */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireSessionUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  if ((await countApiTokens(user.id)) >= MAX_TOKENS_PER_USER) {
    return apiError(
      409,
      'too_many_tokens',
      `You can have at most ${MAX_TOKENS_PER_USER} tokens. Revoke one first.`,
    );
  }
  return json(await createApiToken(user.id, parsed.data.name), 201);
};
