# Practice starter

A ready-to-run Playwright project for practising against the
**[playwright-lab arena](https://playwright-lab-arena.vercel.app)**: realistic apps with real APIs, real logins and
two-factor auth. Clone the repo, install, and your first test runs in a couple of minutes.

## Quick start

You need [Node.js](https://nodejs.org) 20.12 or newer.

```bash
git clone https://github.com/sourabhkejriwal/playwright-lab.git
cd playwright-lab/practice
npm install
npx playwright install chromium
npm test
```

`npm test` runs the examples against the live arena and prints a report. Open the HTML report with `npm run report`.

## Demo logins

Shared accounts anyone can use. The password for all of them is **`Demo-pass-1`**.

| Email                    | What it's for                                                                                     |
| ------------------------ | ------------------------------------------------------------------------------------------------- |
| `demo@inbox.test`        | A plain login, no two-factor.                                                                     |
| `demo-totp@inbox.test`   | Two-factor with an authenticator app. Secret: `JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP` (add it to an authenticator app, or generate codes in a test with `totpCode()`). |
| `demo-email@inbox.test`  | Two-factor with email codes. Codes arrive in its [public test inbox](https://playwright-lab-arena.vercel.app/inbox/demo-email@inbox.test). |
| `demo-locked@inbox.test` | Always refused with "This account is locked. Contact support to unlock it.", for error-path tests. |

They're also listed on the arena's login and sign-up pages, and in [`support/demo-accounts.ts`](support/demo-accounts.ts).

Demo accounts are **shared**: other people may be logged in at the same time, their password and two-factor
settings can't be changed, and their app data resets every day. When a test changes data or needs a known
starting point, use the **`account` fixture** instead: it signs up a brand-new user just for that test.

## What's in here

```
practice/
  playwright.config.ts       baseURL (the arena), browsers, traces, the login setup project
  .env.example               copy to .env to point at another arena (ARENA_URL)
  support/
    demo-accounts.ts         the demo logins above
    fixtures.ts              `test` with `account`, `loginPage` and `inbox` fixtures, plus totpCode()
    pages/LoginPage.ts       a page object for /login
  tests/
    auth.setup.ts            logs in once and saves the session to .auth/demo.json
    examples/                eight worked examples, from a first test to network mocking
    my-tests/                your tests go here; start from my-first-challenge.spec.ts
```

| Example                       | Shows                                                                      |
| ----------------------------- | -------------------------------------------------------------------------- |
| `01-first-test.spec.ts`       | `goto`, role-based locators, `selectOption`, web-first assertions          |
| `02-login-ui.spec.ts`         | a page object, `beforeEach`, success and error paths with demo logins      |
| `03-storage-state.spec.ts`    | starting already logged in with `storageState` from a setup project        |
| `04-two-factor-totp.spec.ts`  | authenticator-app codes generated in the test with `otpauth`               |
| `05-two-factor-email.spec.ts` | turning on email codes through the API, then reading codes from the inbox |
| `06-fresh-account.spec.ts`    | the `account` fixture: a new user with known data                          |
| `07-api.spec.ts`              | API testing with `page.request`: create, update, validate, delete          |
| `08-network-mock.spec.ts`     | `page.route` to fake an empty API response                                 |

## Solving challenges

1. Pick one at [the challenges page](https://playwright-lab-arena.vercel.app/challenges). Each lists its starting
   page, the steps, and what your test must check.
2. Write the test in `tests/my-tests/` (copy `my-first-challenge.spec.ts`). Import `test` and `expect` from
   `../../support/fixtures`.
3. Run it in UI mode, which shows each step and lets you pick locators: `npx playwright test tests/my-tests --ui`.
4. When it passes, log in to the arena, mark the challenge solved, and compare your test with the reference
   solution on the challenge page.

## Handy commands

| Command                                         | What it does                                              |
| ----------------------------------------------- | --------------------------------------------------------- |
| `npm test`                                      | every test, headless                                      |
| `npm run test:examples` / `npm run test:mine`   | only the examples, or only your tests                     |
| `npm run test:ui`                               | UI mode: watch, step through, and pick locators           |
| `npm run test:headed`                           | watch the browser while tests run                         |
| `npx playwright test -g "locked"`               | only tests whose title matches                            |
| `npx playwright test --debug`                   | step through with the inspector                           |
| `npm run codegen`                               | record clicks on the arena and generate test code         |
| `npm run report`                                | open the last HTML report (with traces of failed retries) |
| `npm run typecheck`                             | TypeScript check of the whole project                     |

## Tips

- **Read codes from email.** Any address ending in `@inbox.test` has a public inbox at `/inbox/<address>`, also
  available as JSON at `/api/inbox/<address>/latest?subject=…`. The `inbox` fixture waits for a message and pulls
  the code out (see example 05). Accounts on that domain are deleted after 7 days.
- **Reset an app.** Every practice app has `POST /api/<app>/reset` (bank, shop, board, widgets), which puts the
  logged-in user's data back to the start.
- **The API reference** is at [/docs/api](https://playwright-lab-arena.vercel.app/docs/api).
- **Run against a local arena.** In another terminal, `cd ../arena && pnpm install && pnpm build && pnpm start`,
  then put `ARENA_URL=http://localhost:4321` in a `.env` file here.
- **More browsers.** Uncomment the Firefox and WebKit projects in `playwright.config.ts`, then
  `npx playwright install firefox webkit`.
