# arena

The practice arena: realistic apps with real REST APIs, real accounts and opt-in two-factor auth, for
writing Playwright tests against. It lives in `arena/` of the playwright-lab repo but is a **separate
project**: its own `package.json`, lockfile, conventions and deploy (Vercel). The root static site and its
rules (POM fixtures, four browser projects, GitHub Pages) do not apply here.

**The repo is public.** Never commit secrets, real email addresses or tokens. Never name the root project's
reference PDF.

## Commands (run inside `arena/`)

| Command                                   | What it does                                                      |
| ----------------------------------------- | ----------------------------------------------------------------- |
| `pnpm build`                              | Production build (Node adapter locally, Vercel adapter on Vercel) |
| `pnpm start`                              | Serve the build: `node dist/server/entry.mjs` (HOST, PORT env)    |
| `pnpm check`                              | `astro check`: must report 0 errors, 0 warnings, 0 hints          |
| `pnpm test`                               | Build, start a server on PORT (default 4400), run every spec      |
| `SKIP_BUILD=1 pnpm test`                  | Same, reusing the existing `dist/`                                |
| `BASE_URL=https://… pnpm test:challenges` | Run the reference solutions against a deployed copy               |
| `pnpm format`                             | Prettier                                                          |

- In a cloud container whose Chromium differs from Playwright 1.65's, add `PW_CHROMIUM_PATH=/opt/pw-browsers/chromium`.
- Several people working at once? Give each their own `PORT` (e.g. `PORT=4402 pnpm test`).
- Don't use `astro dev` from an agent: Astro 7 backgrounds it when it detects an AI agent. Build and `pnpm start`
  instead, or `astro dev --background` / `astro dev stop`.

## Stack

Astro 7 (`output: 'server'`) · React 19 islands · Tailwind 4 · Postgres via `pg` (Neon in production) or
PGlite (in-process Postgres, when `DATABASE_URL` is unset) · Zod 4 · `otpauth` + `qrcode` for TOTP ·
Resend's HTTP API for email · Playwright 1.65.

## Layout

```
src/
  middleware.ts            sets locals.user from the session cookie or `Authorization: Bearer <api token>`;
                           redirects anonymous visitors away from /apps/* and /account
  lib/db/                  getDb() → { query, one, exec, tx }; migrate.ts applies src/db/migrations/*.sql
  lib/auth/                password hashing (scrypt), sessions, users, requireUser()
  lib/http.ts              json(), apiError(), parseBody(request, zodSchema), unauthorized(), notFound()
  lib/crypto.ts            newId(prefix), randomToken(), sha256(), encryptSecret()/decryptSecret(), numericCode()
  lib/ratelimit.ts         rateLimit(key, limit, windowSeconds) — Postgres-backed fixed window
  lib/registry.ts          AppMeta / Challenge types; apps + challenges discovered from src/apps/*/
  lib/progress.ts          solved challenges per user
  db/migrations/           NNNN_name.sql, applied in order once each
  apps/<id>/               one folder per practice app (see "Adding a practice app")
  layouts/ArenaLayout.astro  terminal-styled chrome for arena pages
  layouts/AppLayout.astro    light product-style shell for practice apps
  islands/                 arena-wide React islands (forms, SolvedToggle) and api.ts (fetch wrapper)
  pages/                   routes. Arena: /, /challenges, /challenges/[slug], /apps, /login, /signup, /account
tests/
  fixtures.ts              `test` with `account` (fresh user, page already logged in) and `newAccount()`
  platform/                tests of the arena itself
  challenges/<app>/        reference solutions, one spec per challenge
```

## Ownership while several agents work in parallel

Each feature owns its folders and must not edit another's. Shared core files (`src/lib/**` except your own
new files, `src/middleware.ts`, `src/layouts/**`, `src/components/**`, `src/styles/**`, `tests/fixtures.ts`,
`astro.config.mjs`, `package.json`) are the lead's: if you need a change there, don't make it — describe it
in your final report. You may add **new** files under `src/lib/<your-app>/`.

| Feature | Owns                                                                                                                                                                                                                                                                                                                                                                                             | Migrations |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| core    | everything not listed below                                                                                                                                                                                                                                                                                                                                                                      | 0001–0099  |
| auth    | `src/lib/auth/**`, `src/lib/email/**`, `src/pages/api/auth/**`, `src/pages/{login,signup,forgot-password,reset-password,verify-email}.astro`, `src/pages/inbox/**`, `src/pages/account/**`, `src/pages/api/{account,inbox,tokens}/**`, `src/islands/{LoginForm,SignupForm}.tsx`, `src/islands/account/**`, `src/apps/account/**`, `tests/challenges/account/**`, `tests/platform/auth-*.spec.ts` | 0100–0199  |
| bank    | `src/apps/bank/**`, `src/pages/apps/bank/**`, `src/pages/api/bank/**`, `tests/challenges/bank/**`                                                                                                                                                                                                                                                                                                | 0200–0299  |
| shop    | `src/apps/shop/**`, `src/pages/apps/shop/**`, `src/pages/api/shop/**`, `tests/challenges/shop/**`                                                                                                                                                                                                                                                                                                | 0300–0399  |
| board   | `src/apps/board/**`, `src/apps/api/**`, `src/pages/apps/board/**`, `src/pages/api/board/**`, `src/pages/docs/**`, `tests/challenges/board/**`, `tests/challenges/api/**`                                                                                                                                                                                                                         | 0400–0499  |
| widgets | `src/apps/widgets/**`, `src/pages/apps/widgets/**`, `src/pages/api/widgets/**`, `public/widgets/**`, `tests/challenges/widgets/**`                                                                                                                                                                                                                                                               | 0500–0599  |

## Adding a practice app

1. `src/apps/<id>/meta.ts` exports `app: AppMeta` (id, name, tagline, description, path `/apps/<id>`, order, topics).
2. `src/apps/<id>/challenges.ts` exports `challenges: Challenge[]` (see `src/lib/registry.ts`).
3. Pages under `src/pages/apps/<id>/` use `AppLayout` with `app="<id>"` and the app's `nav`. Interactive parts are
   React islands in `src/apps/<id>/islands/*.tsx`, hydrated with `client:only="react"` (or `client:load` with
   controls disabled until mounted). A server-rendered form is clickable before React hydrates, and a click then
   does a native form submit or nothing at all: a race no learner's test should hit.
4. APIs under `src/pages/api/<id>/`. Server logic shared by pages and APIs goes in `src/apps/<id>/server.ts`.
   Document every endpoint in `src/apps/<id>/api-docs.ts` (`apiDocs: ApiDocGroup`, see `src/lib/registry.ts`);
   the /docs/api page lists them all.
5. Schema in `src/db/migrations/<range>_<id>.sql`; give the app a colour in `src/styles/tokens.css` only via the
   lead (an accent already exists for bank, shop, board, widgets).
6. Every app has `POST /api/<id>/reset` → 200, which wipes the caller's data for that app and re-seeds the
   defaults, and seeds lazily on the first visit, so a fresh account always sees the same starting data.

## API conventions

- JSON in, JSON out. Errors are `{ error: { code, message, fields? } }` via `apiError()`; `code` is a stable
  snake_case string tests can assert on. Status codes mean what they say: 400 bad JSON, 401 not signed in,
  403 not allowed, 404 missing, 409 conflict, 422 validation (`fields` per input), 429 rate limited (with
  `retry-after`).
- Start every handler that needs a user with `const user = requireUser(locals); if (user instanceof Response) return user;`
- Validate bodies with `parseBody(request, ZodSchema)`. Validate query params too.
- **Scope every query to the user**: `WHERE user_id = $1`. A user must never see or change another's rows;
  return 404 (not 403) for another user's id.
- Collections: `GET /api/<app>/<things>?page=1&pageSize=10` → `{ items, page, pageSize, total }`.
- Money: integer cents in the database and the API (`amountCents`), formatted only in the UI.
- Ids: `newId('txn')` → `txn_…`. Timestamps: ISO strings in JSON.
- Use `tx()` for anything that must be atomic (a transfer, an order).

## SQL conventions

- Types: `text`, `integer`, `boolean`, `timestamptz`, `jsonb`. Avoid `bigint` and `numeric` (drivers return strings).
- Migrations run on both Postgres 17 (Neon) and PGlite; stick to standard Postgres. No extensions.
- Tables are prefixed with the app id (`bank_accounts`, `shop_orders`) and every row has `user_id text NOT NULL
REFERENCES users(id) ON DELETE CASCADE` unless it is shared catalogue data.
- Never edit a migration once committed; add a new file in your range.

## UI conventions

- Arena pages: terminal design (tokens in `src/styles/tokens.css`, utilities like `bg-surface`, `text-muted`,
  `text-pass`, classes `term-btn`, `term-input`). Practice apps: light product UI with `bg-app-*`, `text-app-*`,
  `border-app-*` utilities and `app-btn`, `app-btn-secondary`, `app-btn-danger`, `app-input`, `app-card`.
  **Never write raw colours in components.**
- Accessible first: real `<button>`, `<label>`ed inputs, landmarks, `role="alert"` for errors,
  `role="status"` for confirmations, dialogs as `<dialog>` or `role="dialog"` with `aria-modal` and a name.
  Tests locate by role and name, so names must be stable and unique on the page.
- Some deliberate difficulty is the point (delays, spinners, dialogs, new tabs, iframes, shadow DOM, dynamic ids),
  but it must be deterministic: fixed delays like 1.5–2.5 s, never random failures unless a challenge is about
  retries, and then seeded or controlled by a query parameter.
- `data-testid` is allowed where a challenge practises `getByTestId`; say so in the challenge.
- Works at 375 px wide.

## Challenges and reference solutions

- Slug: `<app>-<kebab-name>`, unique. Difficulty and XP: easy 25–30, medium 50–60, hard 100.
- `steps` say what to do in the app; `acceptance` says what the test must assert. Write them for a learner:
  concrete values (names, amounts) that exist in the seeded data.
- Each challenge has exactly one reference spec at `tests/challenges/<app>/<name>.spec.ts`, named in `solution`.
  It must pass against a fresh local server and against production.
- Reference specs are teaching material:
  - `import { test, expect } from '../../fixtures';` and use the `account` fixture for a fresh, logged-in user
    (or `makeAccount()`/`signUp()` when the challenge is about signing up or logging in).
  - One `test.describe('<challenge slug>', …)` per file. Short comments on the non-obvious Playwright moves.
  - User-facing locators (`getByRole`, `getByLabel`, `getByText`, `getByTestId` where the challenge says so),
    web-first assertions, **no `waitForTimeout`**, no XPath, no `force: true`, no `any`.
  - Tests must not depend on each other or on order; each starts from its own fresh account.

## Demo accounts and the practice starter

- `src/lib/auth/demo.ts` defines four shared demo users (password `Demo-pass-1`): standard, TOTP (published
  secret), email-code, and locked. They're created after migrations on every cold start. Their security settings
  are locked (`requireSessionUser` returns 403 `demo_account`), logins and codes don't cancel each other, rate
  limits count per IP, and the daily cron wipes their `bank_|shop_|board_|widgets_` rows. New app tables keep
  that prefix and a `user_id` column so the reset covers them.
- `../practice/` is the learner starter (npm, not pnpm). It imports nothing from `arena/`, but its examples
  depend on arena UI text and APIs: `arena.yml` runs it against a local arena, so a breaking change shows up there.
  Keep `practice/support/demo-accounts.ts` in sync with `demo.ts`.

## Environment

See `.env.example`. Production needs `DATABASE_URL` (Neon via Vercel Storage), `APP_SECRET`, and for real
email `RESEND_API_KEY` + `EMAIL_FROM`. Locally none are needed: PGlite in memory, and mail goes only to the
test inbox.

## Gotchas

- **PGlite runs one statement per `query()`**; multi-statement SQL (migrations, seeds) must go through `exec()`.
- `pg` and PGlite both return `timestamptz` as `Date`; convert with `.toISOString()` before sending JSON.
- Astro's origin check rejects cross-site **form** posts; JSON APIs are unaffected.
- A `role="status"` element in shared chrome would clash with every page's status messages, which is why the
  demo-storage notice is an `<aside>`.
