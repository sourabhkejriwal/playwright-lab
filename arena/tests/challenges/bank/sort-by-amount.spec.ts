import { test, expect } from '../../fixtures';
import type { Page } from '@playwright/test';

/** "-$1,650.00" → -1650 */
const toNumber = (text: string): number => Number(text.replace(/[$,]/g, ''));

/** The signed amounts in the table, top to bottom. */
async function amounts(page: Page): Promise<number[]> {
  // allTextContents() reads once and does not retry, so callers wait for the table to settle first.
  const cells = await page.getByRole('cell', { name: /^[+-]\$/ }).allTextContents();
  return cells.map(toNumber);
}

test.describe('bank-sort-by-amount', () => {
  test('sorts by amount, largest first and then smallest first', async ({ page, account: _ }) => {
    await page.goto('/apps/bank/transactions');
    const header = page.getByRole('columnheader', { name: 'Amount' });
    const firstAmount = page.getByRole('cell', { name: /^[+-]\$/ }).first();

    await expect(header).toHaveAttribute('aria-sort', 'none');

    await header.getByRole('button').click();
    await expect(header).toHaveAttribute('aria-sort', 'descending');
    // A web-first assertion on the first row waits for the new data to arrive.
    await expect(firstAmount).toHaveText('+$2,480.00');
    await expect(page.getByRole('table')).not.toHaveAttribute('aria-busy', 'true');
    const desc = await amounts(page);
    expect(desc).toHaveLength(10);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));

    await header.getByRole('button').click();
    await expect(header).toHaveAttribute('aria-sort', 'ascending');
    await expect(firstAmount).toHaveText('-$1,650.00');
    await expect(page.getByRole('table')).not.toHaveAttribute('aria-busy', 'true');
    const asc = await amounts(page);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));

    // The order carries on across pages.
    await page.getByRole('button', { name: 'Next' }).click();
    await expect(page.getByText('Page 2 of 4')).toBeVisible();
    await expect(page.getByRole('table')).not.toHaveAttribute('aria-busy', 'true');
    const page2 = await amounts(page);
    expect(page2[0]).toBeGreaterThanOrEqual(asc[asc.length - 1]!);
  });
});
