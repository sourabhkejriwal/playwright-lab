import * as OTPAuth from 'otpauth';
import type { APIRequestContext } from '@playwright/test';
import { test, expect, makeAccount, signUp, type Account } from '../fixtures';

/** Turns on the authenticator app for the user signed in on `request`. */
async function enableTotp(request: APIRequestContext) {
  const setup = await request.post('/api/account/totp/setup');
  expect(setup.status()).toBe(200);
  const { secret } = await setup.json();
  const totp = new OTPAuth.TOTP({
    secret: OTPAuth.Secret.fromBase32(secret),
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
  });
  const code = totp.generate();
  const enable = await request.post('/api/account/totp/enable', { data: { code } });
  expect(enable.status(), await enable.text()).toBe(200);
  const { recoveryCodes } = (await enable.json()) as { recoveryCodes: string[] };
  return { totp, code, recoveryCodes };
}

async function latestMail(request: APIRequestContext, email: string, subject: string) {
  let text = '';
  await expect
    .poll(async () => {
      const res = await request.get(`/api/inbox/${email}/latest`, { params: { subject } });
      text = res.ok() ? (await res.json()).text : '';
      return text;
    })
    .not.toBe('');
  return text;
}

const codeIn = (text: string) => text.match(/\b(\d{6})\b/)![1]!;
const nextStep = (totp: OTPAuth.TOTP) => totp.generate({ timestamp: Date.now() + 30_000 });

test.describe('two-factor login', () => {
  let anon: APIRequestContext;
  test.beforeEach(async ({ playwright, baseURL }) => {
    anon = await playwright.request.newContext({ baseURL });
  });
  test.afterEach(async () => anon.dispose());

  const login = (account: Account) =>
    anon.post('/api/auth/login', { data: { email: account.email, password: account.password } });

  test('setup alone does not turn two-factor on', async ({ request }) => {
    const account = await signUp(request);
    expect((await request.post('/api/account/totp/setup')).status()).toBe(200);
    expect((await (await request.get('/api/auth/me')).json()).user.totpEnabled).toBe(false);
    const res = await login(account);
    expect(await res.json()).toHaveProperty('user.email', account.email);
  });

  test('login asks for a code and sets no session; a replayed code is refused', async ({ request }) => {
    const account = await signUp(request);
    const { totp, code } = await enableTotp(request);

    const res = await login(account);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ mfaRequired: true, methods: ['totp', 'recovery'] });
    const cookies = (await anon.storageState()).cookies;
    expect(cookies.find((c) => c.name === 'arena_mfa')?.httpOnly).toBe(true);
    expect(cookies.find((c) => c.name === 'arena_session')).toBeUndefined();
    expect((await anon.get('/api/auth/me')).status()).toBe(401);

    // The code that enabled two-factor used up its time step.
    const replay = await anon.post('/api/auth/mfa/verify', { data: { method: 'totp', code } });
    expect(replay.status()).toBe(401);
    expect((await replay.json()).error.code).toBe('code_reused');

    const ok = await anon.post('/api/auth/mfa/verify', { data: { method: 'totp', code: nextStep(totp) } });
    expect(ok.status()).toBe(200);
    expect((await ok.json()).user.email).toBe(account.email);
    expect((await anon.get('/api/auth/me')).status()).toBe(200);
  });

  test('five wrong codes end the pending login', async ({ request }) => {
    const account = await signUp(request);
    const { totp } = await enableTotp(request);
    await login(account);
    for (let i = 0; i < 4; i++) {
      const res = await anon.post('/api/auth/mfa/verify', { data: { method: 'totp', code: '000000' } });
      expect(res.status()).toBe(401);
      expect((await res.json()).error.code).toBe('invalid_code');
    }
    const fifth = await anon.post('/api/auth/mfa/verify', { data: { method: 'totp', code: '000000' } });
    expect(fifth.status()).toBe(429);
    expect((await fifth.json()).error.code).toBe('too_many_attempts');

    const late = await anon.post('/api/auth/mfa/verify', { data: { method: 'totp', code: nextStep(totp) } });
    expect(late.status()).toBe(401);
    expect((await late.json()).error.code).toBe('mfa_session_expired');
  });

  test('verify without a pending login is refused', async () => {
    const res = await anon.post('/api/auth/mfa/verify', { data: { method: 'totp', code: '123456' } });
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe('mfa_session_expired');
  });

  test('recovery codes work once and regenerating retires the old set', async ({ request }) => {
    const account = await signUp(request);
    const { recoveryCodes } = await enableTotp(request);
    expect(recoveryCodes).toHaveLength(10);

    await login(account);
    const first = await anon.post('/api/auth/mfa/verify', {
      data: { method: 'recovery', code: recoveryCodes[0] },
    });
    expect(first.status()).toBe(200);
    await anon.post('/api/auth/logout');

    await login(account);
    const again = await anon.post('/api/auth/mfa/verify', {
      data: { method: 'recovery', code: recoveryCodes[0] },
    });
    expect(again.status()).toBe(401);
    expect((await again.json()).error.code).toBe('invalid_code');

    const wrongPassword = await request.post('/api/account/recovery-codes', {
      data: { password: 'Wrong-pass-1' },
    });
    expect(wrongPassword.status()).toBe(422);
    expect((await wrongPassword.json()).error.code).toBe('invalid_password');
    const regen = await request.post('/api/account/recovery-codes', { data: { password: account.password } });
    const fresh = (await regen.json()).recoveryCodes as string[];
    expect(fresh).toHaveLength(10);
    expect(fresh).not.toContain(recoveryCodes[1]);

    await login(account);
    const old = await anon.post('/api/auth/mfa/verify', {
      data: { method: 'recovery', code: recoveryCodes[1] },
    });
    expect(old.status()).toBe(401);
    const security = await (await request.get('/api/account/security')).json();
    expect(security).toMatchObject({ totpEnabled: true, recoveryCodesRemaining: 10 });
  });

  test('disabling needs the password and brings back the plain login', async ({ request }) => {
    const account = await signUp(request);
    await enableTotp(request);
    const wrong = await request.post('/api/account/totp/disable', { data: { password: 'Wrong-pass-1' } });
    expect(wrong.status()).toBe(422);
    expect((await wrong.json()).error.fields.password).toBe('The password is incorrect.');
    const ok = await request.post('/api/account/totp/disable', { data: { password: account.password } });
    expect((await ok.json()).user.totpEnabled).toBe(false);
    expect(await (await login(account)).json()).toHaveProperty('user.email', account.email);
  });
});

test.describe('email codes', () => {
  test('a code dies after 5 wrong tries', async ({ request }) => {
    const account = await signUp(request);
    expect((await request.post('/api/account/email-otp/start')).status()).toBe(200);
    const code = codeIn(await latestMail(request, account.email, 'security code'));
    const wrong = code === '000000' ? '111111' : '000000';
    const codes: string[] = [];
    for (let i = 0; i < 5; i++) {
      const res = await request.post('/api/account/email-otp/enable', { data: { code: wrong } });
      codes.push((await res.json()).error.code);
    }
    expect(codes).toEqual([
      'invalid_code',
      'invalid_code',
      'invalid_code',
      'invalid_code',
      'too_many_attempts',
    ]);
    const right = await request.post('/api/account/email-otp/enable', { data: { code } });
    expect(right.status()).toBe(422);
    expect((await right.json()).error.code).toBe('too_many_attempts');
  });

  test('sign-in codes are rate limited and single use', async ({ request, playwright, baseURL }) => {
    const account = await signUp(request);
    await request.post('/api/account/email-otp/start');
    const enableCode = codeIn(await latestMail(request, account.email, 'security code'));
    const enabled = await request.post('/api/account/email-otp/enable', { data: { code: enableCode } });
    expect((await enabled.json()).recoveryCodes).toHaveLength(10);

    const anon = await playwright.request.newContext({ baseURL });
    const login = await anon.post('/api/auth/login', {
      data: { email: account.email, password: account.password },
    });
    expect((await login.json()).methods).toEqual(['email', 'recovery']);
    expect((await anon.post('/api/auth/mfa/email')).status()).toBe(200);
    const tooSoon = await anon.post('/api/auth/mfa/email');
    expect(tooSoon.status()).toBe(429);
    expect(Number(tooSoon.headers()['retry-after'])).toBeGreaterThan(0);

    const code = codeIn(await latestMail(request, account.email, 'sign-in code'));
    expect((await anon.post('/api/auth/mfa/verify', { data: { method: 'email', code } })).status()).toBe(200);
    await anon.post('/api/auth/logout');

    await anon.post('/api/auth/login', { data: { email: account.email, password: account.password } });
    const reused = await anon.post('/api/auth/mfa/verify', { data: { method: 'email', code } });
    expect(reused.status()).toBe(401);
    expect((await reused.json()).error.code).toBe('code_expired');
    await anon.dispose();
  });
});

test.describe('test inbox', () => {
  test('only @inbox.test addresses are public', async ({ request }) => {
    for (const path of ['/api/inbox/someone@example.com', '/api/inbox/someone@example.com/latest']) {
      const res = await request.get(path);
      expect(res.status()).toBe(400);
      expect((await res.json()).error.code).toBe('inbox_not_public');
    }
    expect((await request.get('/inbox/someone@example.com')).status()).toBe(400);
    expect((await request.get('/inbox?address=someone@example.com')).status()).toBe(400);
  });

  test('an empty inbox has no latest message; signing up sends a verification email', async ({ request }) => {
    const account = makeAccount();
    const empty = await request.get(`/api/inbox/${account.email}/latest`);
    expect(empty.status()).toBe(404);
    expect(await (await request.get(`/api/inbox/${account.email}`)).json()).toEqual({ messages: [] });

    await signUp(request, account);
    const { messages } = await (await request.get(`/api/inbox/${account.email}`)).json();
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ subject: 'Verify your email address' });
    expect(Object.keys(messages[0]).sort()).toEqual(['createdAt', 'html', 'id', 'subject', 'text']);

    const link = messages[0].text.match(/\/verify-email\?token=\S+/)[0] as string;
    const page1 = await request.get(link);
    expect(page1.status()).toBe(200);
    expect((await (await request.get('/api/auth/me')).json()).user.emailVerified).toBe(true);
    expect((await request.get(link)).status()).toBe(400);
  });
});

test.describe('password reset', () => {
  test('forgot-password answers the same for unknown emails', async ({ request }) => {
    const unknown = await request.post('/api/auth/forgot-password', { data: { email: makeAccount().email } });
    expect(unknown.status()).toBe(200);
    const account = await signUp(request);
    const known = await request.post('/api/auth/forgot-password', { data: { email: account.email } });
    expect(await known.json()).toEqual(await unknown.json());
  });

  test('a reset token works once and ends every session', async ({ request, playwright, baseURL }) => {
    const account = await signUp(request);
    await request.post('/api/auth/forgot-password', { data: { email: account.email } });
    const text = await latestMail(request, account.email, 'Reset');
    const token = decodeURIComponent(text.match(/reset-password\?token=(\S+)/)![1]!);

    const weak = await request.post('/api/auth/reset-password', { data: { token, password: 'short' } });
    expect(weak.status()).toBe(422);
    const ok = await request.post('/api/auth/reset-password', { data: { token, password: 'N3w-passw0rd' } });
    expect(ok.status()).toBe(200);
    expect((await request.get('/api/auth/me')).status()).toBe(401);

    const again = await request.post('/api/auth/reset-password', {
      data: { token, password: 'An0ther-pass' },
    });
    expect(again.status()).toBe(400);
    expect((await again.json()).error.code).toBe('invalid_token');

    const anon = await playwright.request.newContext({ baseURL });
    const login = await anon.post('/api/auth/login', {
      data: { email: account.email, password: 'N3w-passw0rd' },
    });
    expect(login.status()).toBe(200);
    await anon.dispose();
  });

  test('changing the password keeps this session and ends the others', async ({
    request,
    playwright,
    baseURL,
  }) => {
    const account = await signUp(request);
    const other = await playwright.request.newContext({ baseURL });
    await other.post('/api/auth/login', { data: { email: account.email, password: account.password } });
    expect((await other.get('/api/auth/me')).status()).toBe(200);

    const wrong = await request.post('/api/account/password', {
      data: { currentPassword: 'Wrong-pass-1', newPassword: 'N3w-passw0rd' },
    });
    expect((await wrong.json()).error.fields.currentPassword).toBe('The password is incorrect.');
    const ok = await request.post('/api/account/password', {
      data: { currentPassword: account.password, newPassword: 'N3w-passw0rd' },
    });
    expect(await ok.json()).toEqual({ ok: true, otherSessionsEnded: 1 });
    expect((await request.get('/api/auth/me')).status()).toBe(200);
    expect((await other.get('/api/auth/me')).status()).toBe(401);
    await other.dispose();
  });
});

test.describe('API tokens', () => {
  test('tokens are scoped to their owner and shown only once', async ({ request, playwright, baseURL }) => {
    await signUp(request);
    const created = await request.post('/api/tokens', { data: { name: 'mine' } });
    expect(created.status()).toBe(201);
    const { id, token } = await created.json();
    const list = await (await request.get('/api/tokens')).json();
    expect(list).toMatchObject({ page: 1, total: 1, items: [{ id, name: 'mine', lastUsedAt: null }] });
    expect(JSON.stringify(list)).not.toContain(token);

    const bearer = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { authorization: `Bearer ${token}` },
    });
    expect((await (await bearer.get('/api/auth/me')).json()).authVia).toBe('token');
    // A token can read, but can't mint more tokens or change security settings.
    for (const path of ['/api/tokens', '/api/account/totp/setup']) {
      const res = await bearer.post(path, { data: { name: 'more' } });
      expect(res.status()).toBe(403);
      expect((await res.json()).error.code).toBe('session_required');
    }

    const intruder = await playwright.request.newContext({ baseURL });
    await signUp(intruder);
    const steal = await intruder.delete(`/api/tokens/${id}`);
    expect(steal.status()).toBe(404);
    expect((await (await intruder.get('/api/tokens')).json()).total).toBe(0);
    expect((await bearer.get('/api/auth/me')).status()).toBe(200);

    expect((await request.delete(`/api/tokens/${id}`)).status()).toBe(200);
    expect((await bearer.get('/api/auth/me')).status()).toBe(401);
    await Promise.all([bearer.dispose(), intruder.dispose()]);
  });

  test('the user API never returns secrets', async ({ request }) => {
    await signUp(request);
    await enableTotp(request);
    const body = JSON.stringify(await (await request.get('/api/auth/me')).json());
    expect(body).not.toMatch(/secret|hash|password/i);
  });
});
