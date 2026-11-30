import type { User } from './users';
import { unauthorized } from '../http';

/**
 * For API handlers: the signed-in user, or a 401 Response to return as-is.
 *
 *   const user = requireUser(locals);
 *   if (user instanceof Response) return user;
 */
export function requireUser(locals: App.Locals): User | Response {
  return locals.user ?? unauthorized();
}
