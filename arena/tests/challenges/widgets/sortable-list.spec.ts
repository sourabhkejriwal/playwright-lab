import { test, expect } from '../../fixtures';

test.describe('widgets-sortable-list', () => {
  test('reorders the checklist and moves a file between folders', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/drag-and-drop');
    const checklist = page.getByRole('region', { name: 'Release checklist' });
    const steps = checklist.getByRole('list', { name: 'Release steps' }).getByRole('listitem');

    // Unlike click(), dragTo() doesn't wait for the target to be enabled; the page's buttons are enabled
    // once its script has loaded, so check that first.
    await expect(checklist.getByRole('button', { name: 'Save order' })).toBeEnabled();

    // dragTo() presses on the source, moves over the target and releases: real HTML5 drag events.
    await steps.filter({ hasText: 'Run tests' }).dragTo(steps.filter({ hasText: 'Write changelog' }));
    await expect(steps.first()).toContainText('Run tests');

    // The same list can be reordered from the keyboard-friendly buttons.
    await checklist.getByRole('button', { name: 'Move Bump version up' }).click();
    await checklist.getByRole('button', { name: 'Save order' }).click();
    await expect(checklist.getByRole('status')).toHaveText(
      'Saved order: Run tests, Bump version, Write changelog, Tag release, Deploy to production.',
    );

    const files = page.getByRole('region', { name: 'File manager' });
    const archive = files.getByRole('region', { name: /^Archive/ });
    await files.getByText('invoice-0042.pdf').dragTo(archive);
    await expect(files.getByRole('heading', { name: 'Inbox (2)' })).toBeVisible();
    await expect(archive.getByRole('heading')).toHaveText('Archive (2)');
    await expect(archive.getByRole('listitem').filter({ hasText: 'invoice-0042.pdf' })).toBeVisible();
    await expect(files.getByRole('status')).toHaveText('Moved invoice-0042.pdf to Archive.');
  });
});
