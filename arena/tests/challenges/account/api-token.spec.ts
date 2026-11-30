import { test, expect } from '../../fixtures';

test.describe('account-api-token', () => {
  test('a token created in the UI authenticates API calls until it is revoked', async ({
    page,
    account,
    playwright,
    baseURL,
  }) => {
    await page.goto('/account');
    const tokens = page.getByRole('region', { name: 'API tokens' });
    await tokens.getByLabel('Token name').fill('ci');
    await tokens.getByRole('button', { name: 'Create token' }).click();

    // The token is shown once; read it straight from the input.
    const token = await page.getByLabel('New API token').inputValue();
    expect(token).toMatch(/^arena_/);

    // A fresh request context shares nothing with the browser: the header is its only credential.
    const api = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: { authorization: `Bearer ${token}` },
    });
    const me = await api.get('/api/auth/me');
    expect(me.status()).toBe(200);
    expect(await me.json()).toMatchObject({ user: { email: account.email }, authVia: 'token' });

    await tokens.getByRole('button', { name: 'Revoke token ci' }).click();
    await expect(page.getByRole('status')).toHaveText('Token "ci" revoked.');

    const after = await api.get('/api/auth/me');
    expect(after.status()).toBe(401);
    expect((await after.json()).error.code).toBe('unauthorized');
    await api.dispose();
  });
});
