import { test, expect } from '../../fixtures';

test.describe('widgets-keyboard-shortcuts', () => {
  test('opens help with ? and runs commands from the palette', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/forms');
    const shortcuts = page.getByRole('region', { name: 'Keyboard shortcuts' });
    // Key presses don't wait for anything. The page's buttons stay disabled until its script has loaded,
    // so wait for one to be enabled before pressing keys the script listens for.
    await expect(shortcuts.getByRole('button', { name: 'Open command palette' })).toBeEnabled();

    // Shortcuts listen on the window, so press keys on the page rather than on an element.
    await page.keyboard.press('?');
    const help = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(help).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(help).toBeHidden();

    // ControlOrMeta is Ctrl on Windows and Linux, ⌘ on macOS.
    await page.keyboard.press('ControlOrMeta+K');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    const search = palette.getByRole('combobox', { name: 'Search commands' });
    await expect(search).toBeFocused();
    await page.keyboard.type('exp');
    await expect(palette.getByRole('option')).toHaveText(['Export orders']);
    await page.keyboard.press('Enter');
    await expect(palette).toBeHidden();
    await expect(shortcuts.getByRole('status')).toHaveText('Ran command: Export orders');

    await page.keyboard.press('ControlOrMeta+K');
    await expect(search).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(palette.getByRole('option', { selected: true })).toHaveText('Invite teammate');
    await page.keyboard.press('Enter');
    await expect(shortcuts.getByRole('status')).toHaveText('Ran command: Invite teammate');
  });
});
