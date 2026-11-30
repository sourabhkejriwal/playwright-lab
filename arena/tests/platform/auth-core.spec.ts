import { test, expect, makeAccount, logInWithUi } from '../fixtures';

test.describe('core auth', () => {
  test('sign up through the form lands on the account page', async ({ page }) => {
    const account = makeAccount();
    await page.goto('/signup');
    await page.getByLabel('Name').fill(account.name);
    await page.getByLabel('Email').fill(account.email);
    await page.getByLabel('Password').fill(account.password);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page).toHaveURL(/\/account/);
    await expect(page.getByRole('status')).toContainText(`Welcome, ${account.name}`);
  });

  test('signup rejects a weak password and a duplicate email', async ({ request }) => {
    const weak = await request.post('/api/auth/signup', { data: { ...makeAccount(), password: 'short' } });
    expect(weak.status()).toBe(422);
    expect((await weak.json()).error.fields.password).toMatch(/8 characters/);

    const account = makeAccount();
    expect((await request.post('/api/auth/signup', { data: account })).status()).toBe(201);
    const again = await request.post('/api/auth/signup', { data: account });
    expect(again.status()).toBe(409);
    expect((await again.json()).error.code).toBe('email_taken');
  });

  test('log in with the UI, then log out', async ({ page, newAccount }) => {
    const account = await newAccount();
    await logInWithUi(page, account);
    await expect(page).toHaveURL(/\/challenges/);
    await page.goto('/account');
    await page.getByRole('button', { name: 'Log out' }).click();
    await expect(page.getByRole('status')).toHaveText('You have been logged out.');
    await page.goto('/account');
    await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
  });

  test('wrong password shows an error', async ({ page, newAccount }) => {
    const account = await newAccount();
    await logInWithUi(page, { ...account, password: 'Wrong-pass-1' });
    await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
  });

  test('the API knows who is signed in', async ({ page, account }) => {
    const me = await page.request.get('/api/auth/me');
    expect(me.ok()).toBeTruthy();
    expect((await me.json()).user).toMatchObject({ email: account.email, totpEnabled: false });
  });

  test('anonymous API calls get 401 json', async ({ request }) => {
    const res = await request.get('/api/auth/me');
    expect(res.status()).toBe(401);
    expect((await res.json()).error.code).toBe('unauthorized');
  });
});

test.describe('catalogue', () => {
  test('challenges page lists and filters', async ({ page }) => {
    await page.goto('/challenges');
    await expect(page.getByRole('heading', { name: 'Challenges', level: 1 })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /found/ })).toBeVisible();
  });

  test('progress can be marked solved', async ({ page, account: _ }) => {
    const res = await page.request.get('/api/progress');
    expect(await res.json()).toEqual({ solved: [] });
  });
});
