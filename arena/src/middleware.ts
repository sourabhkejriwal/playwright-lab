import { defineMiddleware } from 'astro:middleware';
import { SESSION_COOKIE, userFromApiToken, userFromSessionToken } from './lib/auth/session';

/** Pages that need a signed-in user. Anonymous visitors are sent to /login and brought back after. */
const PROTECTED_PAGES = [/^\/apps\/[^/]+/, /^\/account(\/|$)/];

export const onRequest = defineMiddleware(async (context, next) => {
  context.locals.user = null;
  context.locals.authVia = null;

  const bearer = context.request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (bearer) {
    context.locals.user = await userFromApiToken(bearer.trim());
    if (context.locals.user) context.locals.authVia = 'token';
  } else {
    const token = context.cookies.get(SESSION_COOKIE)?.value;
    if (token) {
      context.locals.user = await userFromSessionToken(token);
      if (context.locals.user) context.locals.authVia = 'session';
      else context.cookies.delete(SESSION_COOKIE, { path: '/' });
    }
  }

  const { pathname, search } = context.url;
  const isApi = pathname.startsWith('/api/');
  if (!isApi && !context.locals.user && PROTECTED_PAGES.some((re) => re.test(pathname))) {
    return context.redirect(`/login?next=${encodeURIComponent(pathname + search)}`);
  }
  return next();
});
