import { test, expect } from '../../support/fixtures';

/**
 * Your turn. Pick a challenge at https://playwright-lab-arena.vercel.app/challenges, then:
 *   1. Rename this test after it, and change `test.fixme` to `test` so it runs.
 *   2. Follow the challenge's steps and check everything under "Your test must check".
 *   3. Run it: npx playwright test tests/my-tests --ui
 *   4. When it passes, mark the challenge solved and compare with the reference solution.
 *
 * The `account` fixture gives you a fresh, logged-in user; drop it if the challenge is about logging in.
 */
test.describe('my challenges', () => {
  test.fixme('bank-reveal-balances', async ({ page, account: _ }) => {
    await page.goto('/apps/bank');
    // TODO: reveal the balances and check them.
    await expect(page.getByRole('button', { name: 'Show balances' })).toBeVisible();
  });
});
