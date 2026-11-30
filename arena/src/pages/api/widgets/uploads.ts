import type { APIRoute } from 'astro';
import { z } from 'zod';
import { apiError, json } from '~/lib/http';
import { requireUser } from '~/lib/auth/guard';
import { getDb } from '~/lib/db';
import { newId } from '~/lib/crypto';
import { uploadProblem } from '~/apps/widgets/limits';
import { countLines, sha256Hex, toUpload, type UploadRow } from '~/apps/widgets/server';

const Query = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** GET /api/widgets/uploads?page=1&pageSize=20 → { items, page, pageSize, total }, oldest first. */
export const GET: APIRoute = async ({ locals, url }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  const query = Query.safeParse(Object.fromEntries(url.searchParams));
  if (!query.success)
    return apiError(422, 'validation_failed', 'page and pageSize must be positive integers.');
  const { page, pageSize } = query.data;
  const db = await getDb();
  const rows = await db.query<UploadRow>(
    `SELECT id, name, size, sha256, lines, content_type, created_at FROM widgets_uploads
      WHERE user_id = $1 ORDER BY created_at, id LIMIT $2 OFFSET $3`,
    [user.id, pageSize, (page - 1) * pageSize],
  );
  const count = await db.one<{ n: number }>(
    'SELECT count(*)::integer AS n FROM widgets_uploads WHERE user_id = $1',
    [user.id],
  );
  return json({ items: rows.map(toUpload), page, pageSize, total: count?.n ?? 0 });
};

/**
 * POST /api/widgets/uploads, multipart/form-data with one `file` field → 201 { id, name, size, sha256, lines, … }.
 * Only metadata is stored: the bytes are hashed and counted, then dropped with the request.
 */
export const POST: APIRoute = async ({ locals, request }) => {
  const user = requireUser(locals);
  if (user instanceof Response) return user;
  if (!(request.headers.get('content-type') ?? '').includes('multipart/form-data')) {
    return apiError(
      400,
      'multipart_required',
      'Send the file as multipart/form-data in a field named `file`.',
    );
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return apiError(400, 'invalid_multipart', 'The multipart body could not be read.');
  }
  const file = form.get('file');
  if (!file || typeof file === 'string') {
    return apiError(422, 'validation_failed', 'Attach a file.', {
      file: 'Attach a file in the `file` field.',
    });
  }
  const problem = uploadProblem(file.name, file.size);
  if (problem) return apiError(422, problem.code, problem.message, { file: problem.message });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const db = await getDb();
  const row = await db.one<UploadRow>(
    `INSERT INTO widgets_uploads (id, user_id, name, size, sha256, lines, content_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, name, size, sha256, lines, content_type, created_at`,
    [
      newId('upl'),
      user.id,
      file.name,
      bytes.byteLength,
      sha256Hex(bytes),
      countLines(bytes),
      file.type || 'text/plain',
    ],
  );
  return json(toUpload(row!), 201);
};
