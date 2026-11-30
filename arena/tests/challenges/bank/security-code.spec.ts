import { test, expect } from '../../fixtures';

test.describe('bank-security-code', () => {
  test('approves a transfer over $1,000 with the code from the phone', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/transfers');
    await page.getByLabel('From account').selectOption('High-Yield Savings');
    await page.getByLabel('Payee').selectOption('Coastline Property Mgmt');
    await page.getByLabel('Amount').fill('1500.00');
    await page.getByRole('button', { name: 'Review transfer' }).click();

    const review = page.getByRole('region', { name: 'Review your transfer' });
    await expect(review).toContainText('need a security code');

    page.once('dialog', (dialog) => dialog.accept());
    await review.getByRole('button', { name: 'Send' }).click();

    const code = page.getByLabel('Security code');
    await expect(code).toBeFocused();

    // The text message lands about 2 seconds later. toContainText retries until it does.
    const phone = page.getByRole('complementary', { name: 'Phone notification' });
    await expect(phone).toContainText(/security code is \d{6}/);
    const realCode = (await phone.textContent())!.match(/security code is (\d{6})/)![1]!;

    // A wrong code first (any code but the real one).
    await code.fill(realCode === '000000' ? '111111' : '000000');
    await page.getByRole('button', { name: 'Confirm transfer' }).click();
    await expect(code).toHaveAccessibleErrorMessage('That code is not right. 2 attempts left.');

    await code.fill(realCode);
    await page.getByRole('button', { name: 'Confirm transfer' }).click();

    const status = page.getByRole('status');
    await expect(status).toContainText('Transfer sent: $1,500.00 to Coastline Property Mgmt');
    await expect(status).toContainText('High-Yield Savings balance: $11,150.00');
    await expect(status).toContainText(/Reference TP-[A-Z0-9]{6}/);
  });
});
