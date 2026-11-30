import { test, expect } from '../../fixtures';

test.describe('widgets-dismiss-dialogs', () => {
  test('dismisses confirm, prompt and beforeunload dialogs', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/dialogs');
    const settings = page.getByRole('region', { name: 'Project settings' });
    const status = settings.getByRole('status');

    // Explicitly dismissing: confirm() returns false.
    page.once('dialog', (dialog) => dialog.dismiss());
    await settings.getByRole('button', { name: 'Delete draft' }).click();
    await expect(status).toHaveText('Kept the draft "Q3 roadmap".');

    // No listener at all: Playwright dismisses the dialog for us, with the same result.
    await page.reload();
    await settings.getByRole('button', { name: 'Delete draft' }).click();
    await expect(status).toHaveText('Kept the draft "Q3 roadmap".');

    // A dismissed prompt returns null.
    page.once('dialog', (dialog) => dialog.dismiss());
    await settings.getByRole('button', { name: 'Rename project' }).click();
    await expect(status).toHaveText('Rename cancelled.');

    // beforeunload: typing counts as user interaction, which the browser requires before it will ask.
    const profile = page.getByRole('region', { name: 'Edit profile' });
    await profile.getByLabel('Display name').fill('Sam R.');
    await expect(profile.getByText('Unsaved changes')).toBeVisible();

    // The click can't finish while the dialog is open, so a handler has to answer it during the click.
    let dialogType = '';
    page.once('dialog', (dialog) => {
      dialogType = dialog.type();
      return dialog.dismiss();
    });
    await profile.getByRole('link', { name: 'Leave to the Widget Lab index' }).click();

    expect(dialogType).toBe('beforeunload');
    await expect(page).toHaveURL(/\/apps\/widgets\/dialogs$/);
    await expect(profile.getByText('Unsaved changes')).toBeVisible();
    await expect(profile.getByLabel('Display name')).toHaveValue('Sam R.');
  });
});
