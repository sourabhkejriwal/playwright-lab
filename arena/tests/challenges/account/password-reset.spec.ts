import { test, expect, logInWithUi } from '../../fixtures';

test.describe('account-password-reset', () => {
  test('reset the password with the link from the test inbox', async ({ page, request, newAccount }) => {
    const account = await newAccount();
    const newPassword = `N3w-${account.password}`;

    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(account.email);
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toHaveText(
      'If an account exists for that email, we sent a link to reset the password.',
    );

    // Poll the public inbox API until the email is there, then pull the link out of its text.
    const latest = `/api/inbox/${account.email}/latest?subject=Reset`;
    let link = '';
    await expect
      .poll(async () => {
        const res = await request.get(latest);
        if (!res.ok()) return '';
        link = (await res.json()).text.match(/https?:\/\/\S+reset-password\S+/)?.[0] ?? '';
        return link;
      })
      .toContain('/reset-password?token=');

    // The link is absolute; keep only its path so the test also works behind another host name.
    const resetPath = new URL(link).pathname + new URL(link).search;
    await page.goto(resetPath);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Confirm new password').fill(newPassword);
    await page.getByRole('button', { name: 'Set new password' }).click();
    await expect(page).toHaveURL(/\/login\?reset=1/);
    await expect(page.getByRole('status')).toHaveText(
      'Your password was changed. Log in with your new password.',
    );

    await logInWithUi(page, account);
    await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
    await logInWithUi(page, { ...account, password: newPassword });
    await expect(page).toHaveURL(/\/challenges/);

    // Reset links are single use.
    await page.goto(resetPath);
    await expect(page.getByRole('alert')).toHaveText('This reset link is invalid, expired or already used.');
  });
});
