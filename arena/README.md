# playwright-lab arena

Practice targets for Playwright: realistic apps with real REST APIs, real accounts, and opt-in two-factor
authentication. Write a test on your own machine, run it against the arena, then compare it with the reference
solution.

**Live: [playwright-lab-arena.vercel.app](https://playwright-lab-arena.vercel.app)** · study notes:
[sourabhkejriwal.github.io/playwright-lab](https://sourabhkejriwal.github.io/playwright-lab/)

## What's inside

64 challenges (17 easy, 38 medium, 9 hard), each with a reference spec in `tests/challenges/`.

| App                      | Challenges | Practises                                                                                                                                                                         |
| ------------------------ | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Account & Security**   | 9          | signup validation, `storageState`, authenticator-app (TOTP) and email two-factor, recovery codes, password reset through the test inbox, API tokens                               |
| **Tidepool Bank**        | 12         | native confirm dialogs, sortable and paginated tables, CSV downloads, new tabs, a session-timeout modal, security codes, API + UI                                                 |
| **Northpeak Outfitters** | 11         | autocomplete combobox, filters and sorting, "load more", undo toasts, coupons, a payment form inside an iframe, `page.route` mocking                                              |
| **Tasklane** (board)     | 8          | drag and drop (`dragTo` and raw mouse moves), modal forms, tag inputs, inline editing, slow feeds, URL filters                                                                    |
| **REST API**             | 8          | CRUD, validation errors, pagination, ETag / `If-Match` concurrency, idempotency keys, 429 with `retry-after`                                                                      |
| **Widget Lab**           | 16         | alert/confirm/prompt, popups and `postMessage`, nested frames, shadow DOM, uploads, downloads, waiting, flaky endpoints, export jobs, date pickers, keyboard shortcuts, clipboard |

Everything an app shows is seeded per account, so tests never collide, and every app has `POST /api/<app>/reset`.
The full API reference is at [/docs/api](https://playwright-lab-arena.vercel.app/docs/api).

## Start practising

The quickest start is the **[practice starter](../practice/)**: a ready-made Playwright project with fixtures,
a page object, eight worked examples and a template for your own tests.

**Demo logins** (password `Demo-pass-1` for all): `demo@inbox.test` (no two-factor), `demo-totp@inbox.test`
(authenticator app, secret `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP`), `demo-email@inbox.test` (email codes, read in the
public inbox) and `demo-locked@inbox.test` (always refused). They're shared: their security settings can't be
changed and their app data resets daily, so tests that change data should sign up their own account.

## Run the reference solutions against the live site

```bash
cd arena
pnpm install
pnpm exec playwright install chromium
BASE_URL=https://playwright-lab-arena.vercel.app pnpm test:challenges
```

Write your own specs anywhere under `tests/` and import `test` from `tests/fixtures.ts`: the `account` fixture
signs up a fresh user through the API, so `page` starts out logged in.

**Two-factor in tests.** Sign up with an address ending in `@inbox.test` and every email it receives (codes,
reset links) is readable at `/inbox` and through `GET /api/inbox/{address}/latest`. Authenticator codes can be
generated in the test with [`otpauth`](https://github.com/hectorm/otpauth) from the key shown during setup. Mail
to `@inbox.test` is public, and those accounts are deleted after 7 days.

## Run it locally

You need Node 22.12+ and pnpm. No database or keys are needed: without `DATABASE_URL` the app uses PGlite, an
in-memory Postgres, and mail only goes to the test inbox.

```bash
cd arena
pnpm install
pnpm build && pnpm start      # http://localhost:4321
pnpm test                     # builds, starts a server on :4400, runs all specs
```

## Deploy

Vercel project `playwright-lab-arena`, root directory `arena/`, deployed from the GitHub integration
(`main` → production). It builds only when `arena/` changed. Environment variables:

| Variable         | Purpose                                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`   | Postgres. Set by the Neon integration (Vercel → Storage).                                                   |
| `APP_SECRET`     | Encrypts TOTP secrets and keys code hashes. Required in production.                                         |
| `RESEND_API_KEY` | Real email through [Resend](https://resend.com). Without it, only `@inbox.test` mail is delivered.          |
| `EMAIL_FROM`     | Sender, e.g. `Practice Arena <onboarding@resend.dev>` (Resend's test sender reaches only your own address). |
| `SITE_URL`       | Public origin used in email links.                                                                          |
| `CRON_SECRET`    | Guards `/api/cron/cleanup`, which Vercel Cron runs daily to delete expired test data.                       |

The `Arena` GitHub workflow type-checks and tests every change to `arena/`, and runs the platform tests against
production after each production deploy.

## Stack

Astro 7 (server output; Node adapter locally, Vercel adapter on Vercel) · React 19 islands · Tailwind 4 ·
Postgres via `pg` (Neon) or PGlite · Zod · `otpauth` · Playwright. Conventions for contributors are in
[CLAUDE.md](CLAUDE.md).
