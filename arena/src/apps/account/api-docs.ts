import type { ApiDocGroup } from '~/lib/registry';

const user = {
  id: 'usr_k3j9QxP2mZr1Lw8v',
  email: 'pw-1a2b3c4d@inbox.test',
  name: 'Test User 1a2b3c4d',
  emailVerified: false,
  totpEnabled: false,
  emailOtpEnabled: false,
  createdAt: '2026-01-15T09:30:00.000Z',
};
const recoveryCodes = ['k7m2p-x9q4t', 'b3n8w-r2v6y', '…8 more'];
const sessionOnly = '403 session_required: an API token can’t make this change; it needs a browser session';
const wrongPassword = '422 invalid_password (`fields.password`), 429 after 10 wrong passwords in 15 minutes';

export const apiDocs: ApiDocGroup = {
  id: 'auth',
  title: 'Accounts, two-factor, inbox and tokens',
  description:
    'Sign-up and login (with opt-in two-factor), password reset, email verification, account security settings, ' +
    'personal API tokens and the public test inbox. Mail to `@inbox.test` addresses is never delivered anywhere: ' +
    'read it with the inbox endpoints to pick up codes and links. Session cookies are httpOnly; every endpoint ' +
    'that needs a user also accepts `Authorization: Bearer <api token>` unless it says otherwise.',
  order: 0,
  endpoints: [
    {
      method: 'POST',
      path: '/api/auth/signup',
      summary: 'Create an account and sign in. Sends a verification email (verifying is optional).',
      auth: false,
      body: { name: 'Test User', email: 'me@inbox.test', password: 'Passw0rd-1' },
      response: { user },
      statuses: {
        201: 'created; the response sets the `arena_session` cookie',
        409: 'email_taken',
        422: 'validation_failed, with a message per field in `fields`',
        429: 'rate_limited (per IP address)',
      },
    },
    {
      method: 'POST',
      path: '/api/auth/login',
      summary:
        'Log in. Without two-factor this starts a session. With two-factor on, it answers `mfaRequired` and sets a ' +
        '10-minute httpOnly `arena_mfa` cookie instead: finish with /api/auth/mfa/verify.',
      auth: false,
      body: { email: 'me@inbox.test', password: 'Passw0rd-1' },
      response: { user },
      statuses: {
        200: '`{ user }` and a session, or `{ mfaRequired: true, methods: ["totp", "email", "recovery"] }`',
        401: 'invalid_credentials',
        429: 'rate_limited: 10 attempts per 15 minutes per email',
      },
    },
    {
      method: 'POST',
      path: '/api/auth/mfa/email',
      summary:
        'During a pending two-factor login, email a 6-digit sign-in code (valid 10 minutes, single use).',
      auth: false,
      body: {},
      response: { sentTo: 'me@inbox.test' },
      statuses: {
        401: 'mfa_session_expired: no pending login (log in with the password first)',
        409: 'method_not_enabled',
        429: 'rate_limited: 1 code per 30 seconds and 5 per hour (see `retry-after`)',
        502: 'email_failed',
      },
    },
    {
      method: 'POST',
      path: '/api/auth/mfa/verify',
      summary:
        'Finish a pending login with an authenticator code, an emailed code or a recovery code. TOTP codes are ' +
        'accepted one 30-second step either side of now, and each step works once.',
      auth: false,
      body: { method: 'totp', code: '123456' },
      response: { user },
      statuses: {
        200: 'signed in; sets `arena_session` and clears `arena_mfa`',
        401: 'invalid_code, code_reused (that TOTP step was already used), code_expired, or mfa_session_expired',
        409: 'method_not_enabled',
        422: 'validation_failed (`method` must be totp, email or recovery)',
        429: 'too_many_attempts: the 5th wrong code ends the pending login; log in again',
      },
    },
    {
      method: 'POST',
      path: '/api/auth/logout',
      summary: 'End this session. A form post is redirected to /login?signedOut=1.',
      auth: false,
      response: { ok: true },
    },
    {
      method: 'GET',
      path: '/api/auth/me',
      summary: 'Who is signed in, and how (`session` or `token`).',
      response: { user, authVia: 'session' },
      statuses: { 401: 'unauthorized' },
    },
    {
      method: 'POST',
      path: '/api/auth/forgot-password',
      summary:
        'Email a password reset link (30 minutes, single use). Always answers 200, so it never reveals whether an ' +
        'account exists.',
      auth: false,
      body: { email: 'me@inbox.test' },
      response: {
        ok: true,
        message: 'If an account exists for that email, we sent a link to reset the password.',
      },
      statuses: { 422: 'validation_failed', 429: 'rate_limited (per IP address)' },
    },
    {
      method: 'POST',
      path: '/api/auth/reset-password',
      summary: 'Set a new password with the token from the reset link. Ends every session of the account.',
      auth: false,
      body: { token: '<token from the link>', password: 'N3w-passw0rd' },
      response: { ok: true },
      statuses: {
        400: 'invalid_token: unknown, expired or already used',
        422: 'validation_failed (weak password; the link is not used up)',
      },
    },
    {
      method: 'POST',
      path: '/api/auth/verify-email',
      summary:
        'Verify an email address with the token from the verification link (opening /verify-email?token= does the same).',
      auth: false,
      body: { token: '<token from the link>' },
      response: { ok: true, email: 'me@inbox.test' },
      statuses: { 400: 'invalid_token' },
    },
    {
      method: 'POST',
      path: '/api/account/verify-email/resend',
      summary: 'Send the verification email again (3 per 10 minutes).',
      response: { sentTo: 'me@inbox.test' },
      statuses: { 403: sessionOnly, 409: 'already_verified', 429: 'rate_limited', 502: 'email_failed' },
    },
    {
      method: 'GET',
      path: '/api/account/security',
      summary: 'Two-factor status and how many recovery codes are left.',
      response: {
        emailVerified: false,
        totpEnabled: true,
        emailOtpEnabled: false,
        recoveryCodesRemaining: 10,
      },
    },
    {
      method: 'POST',
      path: '/api/account/totp/setup',
      summary:
        'Start authenticator-app setup: a new secret (base32), its otpauth:// URL and a QR code as a data URL. ' +
        'Sign-in doesn’t change until /enable confirms a code. Issuer `Playwright Arena`, SHA1, 6 digits, 30 s.',
      response: {
        secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
        otpauthUrl: 'otpauth://totp/Playwright%20Arena:me%40inbox.test?issuer=Playwright%20Arena&secret=…',
        qrDataUrl: 'data:image/png;base64,…',
      },
      statuses: { 403: sessionOnly, 409: 'totp_already_enabled' },
    },
    {
      method: 'POST',
      path: '/api/account/totp/enable',
      summary:
        'Turn the authenticator app on with a current code. Returns 10 recovery codes, shown once (or null when the ' +
        'account already has codes from another method). The code’s time step counts as used.',
      body: { code: '123456' },
      response: { user: { ...user, totpEnabled: true }, recoveryCodes },
      statuses: {
        403: sessionOnly,
        409: 'totp_already_enabled, or totp_setup_required',
        422: 'invalid_code or code_reused (`fields.code`)',
        429: 'rate_limited: 10 tries per 10 minutes',
      },
    },
    {
      method: 'POST',
      path: '/api/account/totp/disable',
      summary: 'Turn the authenticator app off. Needs the account password.',
      body: { password: 'Passw0rd-1' },
      response: { user },
      statuses: { 403: sessionOnly, 409: 'totp_not_enabled', 422: wrongPassword },
    },
    {
      method: 'POST',
      path: '/api/account/email-otp/start',
      summary: 'Email a 6-digit code that turns email codes on (10 minutes, single use, 5 tries).',
      body: {},
      response: { sentTo: 'me@inbox.test' },
      statuses: {
        403: sessionOnly,
        409: 'email_otp_already_enabled',
        429: 'rate_limited: 1 per 30 seconds, 5 per hour',
        502: 'email_failed',
      },
    },
    {
      method: 'POST',
      path: '/api/account/email-otp/enable',
      summary: 'Turn email codes on with the code from /start. Returns recovery codes like /totp/enable.',
      body: { code: '123456' },
      response: { user: { ...user, emailOtpEnabled: true }, recoveryCodes },
      statuses: {
        403: sessionOnly,
        409: 'email_otp_already_enabled',
        422: 'invalid_code, code_expired or too_many_attempts (`fields.code`)',
      },
    },
    {
      method: 'POST',
      path: '/api/account/email-otp/disable',
      summary: 'Turn email codes off. Needs the account password.',
      body: { password: 'Passw0rd-1' },
      response: { user },
      statuses: { 403: sessionOnly, 409: 'email_otp_not_enabled', 422: wrongPassword },
    },
    {
      method: 'POST',
      path: '/api/account/recovery-codes',
      summary: 'Replace the recovery codes with 10 new ones (shown once). The old codes stop working.',
      body: { password: 'Passw0rd-1' },
      response: { recoveryCodes },
      statuses: { 403: sessionOnly, 409: 'mfa_not_enabled', 422: wrongPassword },
    },
    {
      method: 'POST',
      path: '/api/account/password',
      summary: 'Change the password. Keeps this session and signs out every other one.',
      body: { currentPassword: 'Passw0rd-1', newPassword: 'N3w-passw0rd' },
      response: { ok: true, otherSessionsEnded: 1 },
      statuses: {
        403: sessionOnly,
        422: 'validation_failed, or invalid_password (`fields.currentPassword`)',
        429: 'rate_limited',
      },
    },
    {
      method: 'GET',
      path: '/api/account/sessions',
      summary: 'Signed-in sessions of this account; `current` marks the one making the request.',
      response: {
        items: [
          {
            id: 'ses_Pq2…',
            userAgent: 'Mozilla/5.0 …',
            createdAt: '2026-01-15T09:30:00.000Z',
            expiresAt: '2026-01-29T09:30:00.000Z',
            current: true,
          },
        ],
      },
      statuses: { 403: sessionOnly },
    },
    {
      method: 'POST',
      path: '/api/account/sessions/revoke-others',
      summary: 'Sign out every other session of this account.',
      response: { ended: 2 },
      statuses: { 403: sessionOnly },
    },
    {
      method: 'GET',
      path: '/api/tokens',
      summary: 'Your personal API tokens (never the token values).',
      params: { page: 'page number, default 1', pageSize: '1–100, default 20' },
      response: {
        items: [{ id: 'tok_h2K…', name: 'ci', createdAt: '2026-01-15T09:30:00.000Z', lastUsedAt: null }],
        page: 1,
        pageSize: 20,
        total: 1,
      },
      statuses: { 422: 'validation_failed (bad page or pageSize)' },
    },
    {
      method: 'POST',
      path: '/api/tokens',
      summary:
        'Create a token. `token` is in this response only: send it as `Authorization: Bearer <token>`. ' +
        'Needs a browser session.',
      body: { name: 'ci' },
      response: {
        id: 'tok_h2K…',
        name: 'ci',
        createdAt: '2026-01-15T09:30:00.000Z',
        lastUsedAt: null,
        token: 'arena_…',
      },
      statuses: {
        201: 'created',
        403: sessionOnly,
        409: 'too_many_tokens (25 at most)',
        422: 'validation_failed',
      },
    },
    {
      method: 'DELETE',
      path: '/api/tokens/{id}',
      summary: 'Revoke one of your tokens.',
      params: { id: 'token id' },
      response: { ok: true },
      statuses: { 404: 'not_found: no such token, or it belongs to someone else' },
    },
    {
      method: 'GET',
      path: '/api/inbox/{address}',
      summary:
        'Public test inbox: messages sent to an `@inbox.test` address, newest first (at most 50). No sign-in. ' +
        'Mail to any other address is never shown.',
      auth: false,
      params: {
        address: 'an address ending in @inbox.test',
        subject: 'optional: only subjects containing this text',
      },
      response: {
        messages: [
          {
            id: 'eml_x8…',
            subject: 'Your Playwright Arena sign-in code',
            text: 'Your sign-in code is 482913 …',
            html: '<!doctype html>…',
            createdAt: '2026-01-15T09:31:02.000Z',
          },
        ],
      },
      statuses: { 400: 'inbox_not_public: the address doesn’t end in @inbox.test' },
    },
    {
      method: 'GET',
      path: '/api/inbox/{address}/latest',
      summary:
        'The newest message for an `@inbox.test` address. Poll it with `expect.poll` until mail arrives.',
      auth: false,
      params: {
        address: 'an address ending in @inbox.test',
        subject: 'optional: only subjects containing this text',
      },
      response: {
        id: 'eml_x8…',
        subject: 'Reset your password',
        text: 'Hi …, choose a new password here: https://…/reset-password?token=…',
        html: '<!doctype html>…',
        createdAt: '2026-01-15T09:31:02.000Z',
      },
      statuses: { 400: 'inbox_not_public', 404: 'not_found: no message yet' },
    },
  ],
};
