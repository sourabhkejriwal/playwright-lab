import { test, expect } from '../../fixtures';

test.describe('shop-checkout-iframe', () => {
  test('address validation, delivery choice and card payment in an iframe', async ({ page, account }) => {
    const res = await page.request.post('/api/shop/cart', {
      data: { productId: 'ridgeline-shell-jacket', size: 'M', quantity: 1 },
    });
    expect(res.status()).toBe(201);
    await page.goto('/apps/shop/checkout');
    const progress = page.getByRole('navigation', { name: 'Checkout progress' });
    await expect(progress.getByRole('listitem').filter({ hasText: 'Shipping' })).toHaveAttribute(
      'aria-current',
      'step',
    );

    // Step 1: shipping address. A bad US ZIP code first, then a UK address.
    await page.getByLabel('Full name').fill(account.name);
    await page.getByLabel('Street address').fill('10 Downing Street');
    await page.getByLabel('Town or city').fill('London');
    await page.getByLabel('State').fill('NY');
    await page.getByLabel('ZIP code').fill('1234');
    await page.getByRole('button', { name: 'Continue to delivery' }).click();
    await expect(page.getByRole('alert')).toHaveText('Check the highlighted fields.');
    await expect(page.getByLabel('ZIP code')).toHaveAccessibleDescription('Enter a valid ZIP code');

    await page.getByLabel('Country').selectOption({ label: 'United Kingdom' });
    await expect(page.getByLabel('State')).toBeHidden();
    await page.getByLabel('Postcode').fill('SW1A 1AA');
    await page.getByRole('button', { name: 'Continue to delivery' }).click();

    // Step 2: delivery. Standard is free over $100; Express adds $14.95.
    await expect(page.getByRole('heading', { name: 'Delivery method' })).toBeVisible();
    await expect(progress.getByRole('listitem').filter({ hasText: 'Delivery' })).toHaveAttribute(
      'aria-current',
      'step',
    );
    await expect(page.getByTestId('total')).toHaveText('$204.12');
    await page.getByRole('radio', { name: 'Express' }).check();
    await expect(page.getByTestId('shipping')).toHaveText('$14.95');
    await expect(page.getByTestId('total')).toHaveText('$219.07');
    await page.getByRole('button', { name: 'Continue to payment' }).click();

    // Step 3: the card fields live in another document. contentFrame() turns the iframe element into a
    // FrameLocator, and locators inside it work just like on the page.
    const card = page.getByTitle('Secure card payment').contentFrame();
    const placeOrder = page.getByRole('button', { name: 'Place order' });
    await expect(card.getByLabel('Card number')).toBeVisible();
    // The button turns on when the frame reports it is ready (a postMessage from the iframe).
    await expect(placeOrder).toBeEnabled();

    await placeOrder.click();
    await expect(card.getByText('Your card number is incomplete')).toBeVisible();

    await card.getByLabel('Card number').fill('4242 4242 4242 4242');
    await card.getByLabel('Expiry date').fill('12 / 30');
    await card.getByLabel('Security code').fill('123');
    await card.getByLabel('Name on card').fill(account.name);
    await placeOrder.click();

    await expect(page).toHaveURL(/\/apps\/shop\/checkout\/confirmation\?order=/);
    await expect(page.getByRole('heading', { name: 'Thank you for your order!' })).toBeVisible();
    const number = page.getByTestId('order-number');
    await expect(number).toHaveText(/^NP-\d{6}$/);
    const orderNumber = (await number.textContent())!;
    await expect(page.getByRole('link', { name: 'Cart, 0 items' })).toBeVisible();

    await page.getByRole('link', { name: 'Orders', exact: true }).click();
    const row = page.getByRole('row').filter({ has: page.getByRole('link', { name: orderNumber }) });
    await expect(row).toContainText('$219.07');
    await expect(row).toContainText('Processing');
  });
});
