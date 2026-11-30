import { test, expect } from '../../fixtures';

test.describe('shop-add-to-cart', () => {
  test('choose size, colour and quantity, then add to cart', async ({ page, account: _ }) => {
    await page.goto('/apps/shop/products/ridgeline-shell-jacket');
    const add = page.getByRole('button', { name: 'Add to cart' });
    const colours = page.getByRole('group', { name: 'Colour' });

    await expect(page.getByRole('link', { name: 'Cart, 0 items' })).toBeVisible();
    await expect(add).toBeDisabled();

    await page.getByRole('group', { name: 'Size' }).getByRole('radio', { name: 'M' }).check();
    await expect(add).toBeEnabled();

    await colours.getByRole('button', { name: 'Slate' }).click();
    await expect(colours.getByRole('button', { name: 'Slate' })).toHaveAttribute('aria-pressed', 'true');
    await expect(colours.getByRole('button', { name: 'Forest' })).toHaveAttribute('aria-pressed', 'false');

    await page.getByRole('button', { name: 'Increase quantity' }).click();
    await expect(page.getByRole('spinbutton', { name: 'Quantity' })).toHaveValue('2');

    await add.click();
    await expect(page.getByRole('status')).toContainText('Added 2 × Ridgeline Shell Jacket to your cart.');
    const cart = page.getByRole('link', { name: 'Cart, 2 items' });
    await expect(cart).toBeVisible();
    await expect(cart.getByTestId('cart-count')).toHaveText('2');
  });

  test('an out-of-stock product cannot be added', async ({ page, account: _ }) => {
    await page.goto('/apps/shop/products/alpine-guide-boot');
    await expect(page.getByText('Out of stock', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
  });
});
