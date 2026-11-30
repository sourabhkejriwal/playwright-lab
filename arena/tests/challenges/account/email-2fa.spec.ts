import type { APIRequestContext } from '@playwright/test';
import { test, expect, logInWithUi } from '../../fixtures';

/** Waits for a message whose subject contains `subject`, and returns the 6-digit code in it. */
async function codeFromInbox(request: APIRequestContext, email: string, subject: string): Promise<string> {
  let code = '';
  await expect
    .poll(
      async () => {
        const res = await request.get(`/api/inbox/${email}/latest`, { params: { subject } });
        if (!res.ok()) return '';
        code = (await res.json()).text.match(/\b(\d{6})\b/)?.[1] ?? '';
        return code;
      },
      { message: `an email about "${subject}" in ${email}` },
    )
    .toMatch(/^\d{6}$/);
  return code;
}

test.describe('account-email-2fa', () => {
  test('turn on email codes and sign in with one from the inbox', async ({ page, request, account }) => {
    await page.goto('/account');
    const security = page.getByRole('region', { name: 'Security' });
    await security.getByRole('button', { name: 'Enable email codes' }).click();
    await expect(page.getByRole('status')).toContainText(`We sent a 6-digit code to ${account.email}`);

    // The inbox API is public for @inbox.test addresses, so the plain `request` fixture can read it.
    await security
      .getByLabel('Email code')
      .fill(await codeFromInbox(request, account.email, 'security code'));
    await security.getByRole('button', { name: 'Activate email codes' }).click();
    await expect(security.getByText('Two-factor authentication: On (email)')).toBeVisible();

    await page.getByRole('button', { name: 'Log out' }).click();
    await logInWithUi(page, account);
    await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible();
    // With email as the only method, the code is sent as soon as the password is accepted.
    await expect(page.getByRole('status')).toHaveText(`We sent a code to ${account.email}.`);

    await page
      .getByLabel('Authentication code')
      .fill(await codeFromInbox(request, account.email, 'sign-in code'));
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(/\/challenges/);
  });
});
