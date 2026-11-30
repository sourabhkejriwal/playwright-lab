import { test, expect, makeAccount } from '../../fixtures';

test.describe('account-signup-validation', () => {
  test('the sign-up form explains every invalid field, then accepts valid input', async ({ page }) => {
    const account = makeAccount();
    await page.goto('/signup');
    const name = page.getByLabel('Name');
    const email = page.getByLabel('Email');
    const password = page.getByLabel('Password');
    const submit = page.getByRole('button', { name: 'Create account' });

    await submit.click();
    await expect(page.getByRole('alert')).toHaveText('Some fields are invalid.');
    // Each error is linked to its input with aria-describedby, so we can check it belongs to the right field.
    await expect(name).toHaveAccessibleDescription('Enter your name.');
    await expect(email).toHaveAccessibleDescription('Enter a valid email address.');
    await expect(page).toHaveURL(/\/signup/);

    await name.fill(account.name);
    await email.fill(account.email);
    await password.fill('short');
    await submit.click();
    await expect(page.getByText('Password must be at least 8 characters.')).toBeVisible();
    // The fixed errors are gone: the name field is no longer described by an error.
    await expect(name).not.toHaveAccessibleDescription(/Enter your name/);

    await password.fill(account.password);
    await submit.click();
    await expect(page).toHaveURL(/\/account/);
    await expect(page.getByRole('status')).toContainText(`Welcome, ${account.name}!`);
  });
});
