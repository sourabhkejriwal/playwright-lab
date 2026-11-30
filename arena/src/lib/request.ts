import type { APIContext } from 'astro';

/** The caller's IP for rate limiting. Falls back to a constant when the adapter can't tell. */
export function clientIp(context: Pick<APIContext, 'clientAddress' | 'request'>): string {
  const forwarded = context.request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwarded) return forwarded;
  try {
    return context.clientAddress;
  } catch {
    return 'unknown';
  }
}

/** Only same-site relative paths are allowed as a post-login destination (no open redirects). */
export function safeNext(next: string | null | undefined, fallback = '/challenges'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  return next;
}
