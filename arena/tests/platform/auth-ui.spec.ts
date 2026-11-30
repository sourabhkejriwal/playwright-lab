import * as OTPAuth from 'otpauth';
import { test, expect, logInWithUi, signUp } from '../fixtures';

test.describe('account UI', () => {
  test('the test inbox lists mail and opens a message', async ({ page, account }) => {
    await page.goto('/inbox');
    await page.getByLabel('Email address').fill('someone@example.com');
    await page.getByRole('button', { name: 'Open inbox' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      'Only addresses ending in @inbox.test have a public inbox.',
    );

    await page.getByLabel('Email address').fill(account.email);
    await page.getByRole('button', { name: 'Open inbox' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(account.email);
    await page
      .getByRole('list', { name: 'Messages' })
      .getByRole('link', { name: /Verify your email address/ })
      .click();

    await expect(page.getByRole('heading', { name: 'Verify your email address', level: 1 })).toBeVisible();
    await expect(
      page.frameLocator('iframe[title="Email message"]').getByRole('link', { name: 'Verify email' }),
    ).toBeVisible();
    // The plain-text link is clickable and verifies the address.
    await page.getByRole('link', { name: /\/verify-email\?token=/ }).click();
    await expect(page.getByRole('status')).toHaveText(`Thanks! ${account.email} is verified.`);
    await page.goto('/account');
    await expect(page.getByRole('main')).toContainText(`${account.email} (verified)`);
  });

  test('resend the verification email from the account page', async ({ page, account, request }) => {
    await page.goto('/account');
    const banner = page.getByRole('complementary', { name: 'Email verification' });
    await banner.getByRole('button', { name: 'Resend verification email' }).click();
    await expect(banner.getByRole('status')).toHaveText(`Verification email sent to ${account.email}.`);
    const { messages } = await (await request.get(`/api/inbox/${account.email}`)).json();
    expect(messages).toHaveLength(2);
  });

  test('turning off two-factor asks for the password in a dialog', async ({ page, account }) => {
    const setup = await (await page.request.post('/api/account/totp/setup')).json();
    const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(setup.secret) });
    await page.request.post('/api/account/totp/enable', { data: { code: totp.generate() } });

    await page.goto('/account');
    const security = page.getByRole('region', { name: 'Security' });
    await expect(security.getByText('Two-factor authentication: On (authenticator app)')).toBeVisible();
    await expect(security.getByText('10 of 10 recovery codes left.')).toBeVisible();
    await security.getByRole('button', { name: 'Turn off authenticator app' }).click();

    const dialog = page.getByRole('dialog', { name: 'Turn off the authenticator app' });
    await dialog.getByLabel('Password').fill('Wrong-pass-1');
    await dialog.getByRole('button', { name: 'Turn off' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('The password is incorrect.');
    await dialog.getByLabel('Password').fill(account.password);
    await dialog.getByRole('button', { name: 'Turn off' }).click();
    await expect(dialog).toBeHidden();
    await expect(security.getByText('Two-factor authentication: Off')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('Authenticator app turned off.');
  });

  test('with both methods on, the login step can switch to an email code', async ({
    page,
    account,
    request,
  }) => {
    const setup = await (await page.request.post('/api/account/totp/setup')).json();
    const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(setup.secret) });
    await page.request.post('/api/account/totp/enable', { data: { code: totp.generate() } });
    await page.request.post('/api/account/email-otp/start');
    const latest = async (subject: string) => {
      const res = await request.get(`/api/inbox/${account.email}/latest`, { params: { subject } });
      return res.ok() ? ((await res.json()).text.match(/\b(\d{6})\b/)?.[1] ?? '') : '';
    };
    await expect.poll(() => latest('security code')).toMatch(/^\d{6}$/);
    await page.request.post('/api/account/email-otp/enable', {
      data: { code: await latest('security code') },
    });
    await page.request.post('/api/auth/logout');

    await logInWithUi(page, account);
    await expect(page.getByText('Enter the 6-digit code from your authenticator app.')).toBeVisible();
    await page.getByRole('button', { name: 'Use email code instead' }).click();
    await expect(page.getByRole('status')).toHaveText(`We sent a code to ${account.email}.`);
    await expect(page.getByRole('button', { name: 'Use your authenticator app instead' })).toBeVisible();

    await page.getByLabel('Authentication code').fill('000000');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page.getByRole('alert')).toHaveText('That code is incorrect.');

    await expect.poll(() => latest('sign-in code')).toMatch(/^\d{6}$/);
    await page.getByLabel('Authentication code').fill(await latest('sign-in code'));
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(/\/challenges/);
  });

  test('change the password and sign out other sessions', async ({ page, account, playwright, baseURL }) => {
    const other = await playwright.request.newContext({ baseURL });
    await other.post('/api/auth/login', { data: { email: account.email, password: account.password } });

    await page.goto('/account');
    const sessions = page.getByRole('region', { name: 'Sessions' });
    await expect(sessions.getByRole('list', { name: 'Active sessions' }).getByRole('listitem')).toHaveCount(
      2,
    );
    await sessions.getByRole('button', { name: 'Sign out other sessions' }).click();
    await expect(sessions.getByRole('status')).toHaveText('Signed out 1 other session(s).');
    await expect(sessions.getByRole('button', { name: 'Sign out other sessions' })).toBeDisabled();
    expect((await other.get('/api/auth/me')).status()).toBe(401);

    const password = page.getByRole('region', { name: 'Password' });
    await password.getByLabel('Current password').fill(account.password);
    await password.getByLabel('New password').fill('short');
    await password.getByRole('button', { name: 'Change password' }).click();
    await expect(password.getByLabel('New password')).toHaveAccessibleDescription(
      /Password must be at least 8/,
    );
    await password.getByLabel('New password').fill('N3w-passw0rd');
    await password.getByRole('button', { name: 'Change password' }).click();
    await expect(password.getByRole('status')).toHaveText('Password changed.');
    await other.dispose();
  });

  test('anonymous visitors can reach the reset pages but not the account', async ({ page, request }) => {
    await page.goto('/reset-password?token=nope');
    await expect(page.getByRole('alert')).toHaveText('This reset link is invalid, expired or already used.');
    await page.goto('/verify-email?token=nope');
    await expect(page.getByRole('alert')).toHaveText(
      'This verification link is invalid, expired or already used.',
    );
    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
    // The token endpoints need a user.
    expect((await request.get('/api/tokens')).status()).toBe(401);
    await signUp(request);
    expect((await request.get('/api/tokens')).status()).toBe(200);
  });
});
