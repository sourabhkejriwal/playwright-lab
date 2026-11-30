import { test, expect } from '../../fixtures';

test.describe('bank-add-payee', () => {
  test('shows inline errors, then adds the payee', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/payees');
    const name = page.getByLabel('Full name');
    const accountNumber = page.getByLabel('Account number');
    const submit = page.getByRole('button', { name: 'Add payee' });

    // 1. Empty form: every required field explains what is wrong.
    await submit.click();
    // The errors are linked with aria-errormessage, so they are part of the accessibility tree.
    await expect(name).toHaveAccessibleErrorMessage('Enter the payee name.');
    await expect(accountNumber).toHaveAccessibleErrorMessage('Enter the account number.');
    await expect(page.getByLabel('Routing code')).toHaveAccessibleErrorMessage('Choose a routing code.');

    // 2. A well-formed number whose check digit is wrong.
    await name.fill('Rowan Ellery');
    await accountNumber.fill('12345678');
    await page.getByLabel('Routing code').selectOption('58-72-04');
    await submit.click();
    await expect(accountNumber).toHaveAccessibleErrorMessage(
      'This account number is not valid. Check it and try again.',
    );
    await expect(name).not.toHaveAttribute('aria-invalid', 'true');

    // 3. Fixed.
    await accountNumber.fill('12345679');
    await page.getByLabel('Nickname').fill('Pottery class');
    await submit.click();

    await expect(page.getByRole('status')).toHaveText('Rowan Ellery was added to your payees.');
    const payees = page.getByRole('list', { name: 'Payees' });
    await expect(payees.getByRole('heading', { name: 'Rowan Ellery' })).toBeVisible();
    await expect(payees.getByRole('listitem').filter({ hasText: 'Rowan Ellery' })).toContainText(
      'Pottery class',
    );
    // The form is ready for the next payee.
    await expect(name).toHaveValue('');
  });
});
