/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** The signed-in user (session cookie or API token), or null. Set by src/middleware.ts. */
    user: import('./lib/auth/users').User | null;
    /** How the request authenticated. */
    authVia: 'session' | 'token' | null;
  }
}
