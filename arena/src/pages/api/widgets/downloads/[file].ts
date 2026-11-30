import type { APIRoute } from 'astro';
import { requireUser } from '~/lib/auth/guard';
import { notFound } from '~/lib/http';
import { attachment, generatedFile } from '~/apps/widgets/server';

/**
 * GET /api/widgets/downloads/{file} → a file download (content-disposition: attachment).
 * Files: contacts (CSV), settings (JSON), notes (text named with today's UTC date), annual-report (CSV).
 */
export const GET: APIRoute = async ({ locals, params }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const file = generatedFile(params.file ?? '', user.email);
  return file ? attachment(file) : notFound('File');
};
