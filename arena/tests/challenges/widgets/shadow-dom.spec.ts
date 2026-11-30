import { test, expect } from '../../fixtures';

test.describe('widgets-shadow-dom', () => {
  test('fills a shadow DOM form and reaches a nested shadow root', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/shadow-dom');

    // Nothing special is needed: getByLabel and getByRole look inside open shadow roots.
    const billing = page.getByRole('region', { name: 'Billing' });
    await billing.getByLabel('Cardholder name').fill('Sam Rivera');
    await billing.getByLabel('Plan').selectOption('Enterprise');
    await billing.getByLabel('Billing email').fill('billing@example.test');
    await billing.getByRole('button', { name: 'Save billing details' }).click();
    await expect(billing.getByRole('status')).toHaveText(
      'Saved billing details for Sam Rivera on the Enterprise plan. Receipts go to billing@example.test.',
    );

    // The member badge's shadow root sits inside the team card's shadow root: still just a locator.
    const team = page.getByRole('region', { name: 'Team directory' });
    await team.getByRole('button', { name: 'Message Priya Shah' }).click();
    await expect(team.getByText('Started a conversation with Priya Shah.')).toBeVisible();

    // A closed shadow root is invisible to locators, although a person can see and click its button.
    const security = page.getByRole('region', { name: 'Security' });
    await expect(security.getByText('closed shadow root')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reveal recovery codes' })).toHaveCount(0);
  });
});
