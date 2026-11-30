import { test, expect } from '../../fixtures';

test.describe('widgets-nested-frames', () => {
  test('works inside an iframe, two frames deep, and in a frame the parent rewrites', async ({
    page,
    account: _,
  }) => {
    await page.goto('/apps/widgets/frames');

    // contentFrame() turns the <iframe> element into a FrameLocator; locators chained on it search inside.
    const newsletter = page.getByTitle('Newsletter signup').contentFrame();
    await newsletter.getByLabel('Work email').fill('qa@example.test');
    await newsletter.getByLabel('Frequency').selectOption('Monthly roundup');
    await newsletter.getByRole('button', { name: 'Subscribe' }).click();
    await expect(newsletter.getByRole('status')).toHaveText(
      'Subscribed qa@example.test to the monthly roundup.',
    );

    // One contentFrame() per level of nesting.
    const voucher = page
      .getByTitle('Partner portal')
      .contentFrame()
      .getByTitle('Rewards voucher')
      .contentFrame();
    await expect(voucher.getByText('Voucher code:')).toHaveText('Voucher code: FRAME-7Q2X');

    // The parent edits the preview frame's DOM, so make sure that frame has loaded first.
    const preview = page.getByTitle('Email preview').contentFrame();
    await expect(preview.getByRole('heading', { name: 'Your weekly summary' })).toBeVisible();
    await page.getByLabel('Headline').fill('Release 2.0 is live');
    await page.getByRole('button', { name: 'Update preview' }).click();
    await expect(preview.getByRole('heading', { level: 1 })).toHaveText('Release 2.0 is live');
    await expect(preview.getByText('Revision 1')).toBeVisible();
  });
});
