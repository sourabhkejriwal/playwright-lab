import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json, parseBody } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { getChallenge } from '~/lib/registry';
import { setSolved, solvedSlugs } from '~/lib/progress';

/** GET /api/progress → { solved: string[] } */
export const GET: APIRoute = async ({ locals }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  return json({ solved: [...(await solvedSlugs(user.id))].sort() });
};

const Body = z.object({ slug: z.string(), solved: z.boolean() });

/** POST /api/progress { slug, solved } → { slug, solved } */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const parsed = await parseBody(request, Body);
  if ('response' in parsed) return parsed.response;
  if (!getChallenge(parsed.data.slug)) return apiError(404, 'not_found', 'No challenge with that slug.');
  await setSolved(user.id, parsed.data.slug, parsed.data.solved);
  return json(parsed.data);
};
