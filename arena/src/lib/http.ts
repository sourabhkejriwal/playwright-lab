import type { z } from 'zod';

/** A JSON response. Every API in the arena answers in JSON, errors included. */
export function json(data: unknown, init: number | ResponseInit = 200): Response {
  const options = typeof init === 'number' ? { status: init } : init;
  const headers = new Headers(options.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...options, headers });
}

/**
 * The error shape used by every endpoint: `{ error: { code, message, fields? } }`.
 * `code` is stable and meant for tests to assert on; `message` is for people.
 */
export function apiError(
  status: number,
  code: string,
  message: string,
  fields?: Record<string, string>,
  headers?: HeadersInit,
): Response {
  return json({ error: { code, message, ...(fields ? { fields } : {}) } }, { status, headers });
}

export const unauthorized = (): Response =>
  apiError(401, 'unauthorized', 'Sign in, or send an API token as `Authorization: Bearer <token>`.');
export const notFound = (what = 'Resource'): Response => apiError(404, 'not_found', `${what} not found.`);

/**
 * Parses a JSON (or form) body against a Zod schema. Returns the data, or a 400/422 Response
 * listing each invalid field, ready to return from the handler.
 */
export async function parseBody<S extends z.ZodType>(
  request: Request,
  schema: S,
): Promise<{ data: z.infer<S> } | { response: Response }> {
  let raw: unknown;
  try {
    const type = request.headers.get('content-type') ?? '';
    if (type.includes('application/json')) raw = await request.json();
    else if (type.includes('form')) raw = Object.fromEntries(await request.formData());
    else raw = JSON.parse((await request.text()) || '{}');
  } catch {
    return { response: apiError(400, 'invalid_json', 'The request body is not valid JSON.') };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message;
    return { response: apiError(422, 'validation_failed', 'Some fields are invalid.', fields) };
  }
  return { data: result.data };
}
