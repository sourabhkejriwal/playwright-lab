import { test, expect } from '../../fixtures';

test.describe('board-create-task-modal', () => {
  test('create a task with labels, a priority, a due date and an assignee', async ({ page, account: _ }) => {
    await page.goto('/apps/board');
    await page.getByRole('button', { name: 'New task' }).click();

    const dialog = page.getByRole('dialog', { name: 'New task' });
    await expect(dialog).toBeVisible();
    // The dialog moves focus into itself.
    await expect(dialog.getByLabel('Title')).toBeFocused();

    // An empty title is refused before anything is sent.
    await dialog.getByRole('button', { name: 'Create task' }).click();
    await expect(dialog.getByText('Enter a title.')).toBeVisible();

    await dialog.getByLabel('Title').fill('Add a changelog page');
    await dialog.getByLabel('Priority').selectOption('High');
    await dialog.getByLabel('Due date').fill('2027-01-15');

    // The tag input: Enter adds a chip, Backspace in the empty input removes the last one.
    const labels = dialog.getByRole('textbox', { name: 'Labels' });
    for (const label of ['docs', 'feature', 'oops']) {
      await labels.fill(label);
      await labels.press('Enter');
    }
    await labels.press('Backspace');
    await labels.fill('docs');
    await labels.press('Enter');
    await expect(dialog.getByRole('alert')).toHaveText('“docs” is already added.');
    await labels.fill('');
    const chips = dialog.getByRole('list', { name: 'Selected labels' }).getByRole('listitem');
    await expect(chips).toHaveText(['docs', 'feature']);

    // The assignee combobox filters as you type; pick from its listbox.
    await dialog.getByRole('combobox', { name: 'Assignee' }).fill('noo');
    await dialog.getByRole('option', { name: 'Noor Haddad' }).click();
    await expect(dialog.getByRole('combobox', { name: 'Assignee' })).toHaveValue('Noor Haddad');

    await dialog.getByRole('button', { name: 'Create task' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('status', { name: 'Notifications' })).toHaveText('Created WEB-13.');

    const card = page
      .getByRole('region', { name: 'To do' })
      .getByRole('article', { name: 'Add a changelog page' });
    await expect(card).toContainText('WEB-13');
    await expect(card).toContainText('High');
    await expect(card).toContainText('docs');
    await expect(card).toContainText('feature');
    await expect(card).toContainText('Due Jan 15');
    await expect(card).toContainText('Assigned to Noor Haddad');

    await page.reload();
    await expect(page.getByRole('article', { name: 'Add a changelog page' })).toBeVisible();
  });
});
