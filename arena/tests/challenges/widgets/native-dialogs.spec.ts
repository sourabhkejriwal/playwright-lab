import { test, expect } from '../../fixtures';
import type { Dialog } from '@playwright/test';

test.describe('widgets-native-dialogs', () => {
  test('accepts an alert, a confirm and a prompt', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/dialogs');
    const settings = page.getByRole('region', { name: 'Project settings' });
    const status = settings.getByRole('status');

    // A dialog blocks the page until it's answered, so the handler must be registered before the click.
    // We only record what we saw inside it and assert afterwards, where a failure is reported cleanly.
    const seen: { type: string; message: string; defaultValue: string }[] = [];
    const answer = (reply?: string) => (dialog: Dialog) => {
      seen.push({ type: dialog.type(), message: dialog.message(), defaultValue: dialog.defaultValue() });
      return dialog.accept(reply);
    };

    page.once('dialog', answer());
    await settings.getByRole('button', { name: 'Show maintenance notice' }).click();
    await expect(status).toHaveText('Maintenance notice acknowledged.');

    page.once('dialog', answer());
    await settings.getByRole('button', { name: 'Delete draft' }).click();
    await expect(status).toHaveText('Draft "Q3 roadmap" deleted.');

    // accept(text) is how you type into a prompt.
    page.once('dialog', answer('Artemis'));
    await settings.getByRole('button', { name: 'Rename project' }).click();
    await expect(status).toHaveText('Project renamed to "Artemis".');

    expect(seen).toEqual([
      { type: 'alert', message: 'Scheduled maintenance: Saturday 02:00–04:00 UTC.', defaultValue: '' },
      { type: 'confirm', message: 'Delete the draft "Q3 roadmap"? This cannot be undone.', defaultValue: '' },
      { type: 'prompt', message: 'New project name', defaultValue: 'Apollo' },
    ]);
  });
});
