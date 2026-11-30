import { test, expect } from '../../fixtures';

test.describe('api-rate-limit-retry', () => {
  test('hit the limit, then back off for retry-after seconds', async ({ page, account: _ }) => {
    // Waiting out the window takes up to 10 s, more than the default per-test budget allows comfortably.
    test.setTimeout(45_000);
    const api = page.request;

    for (let i = 4; i >= 0; i--) {
      const ok = await api.get('/api/board/limited');
      expect(ok.status()).toBe(200);
      expect(ok.headers()['x-ratelimit-limit']).toBe('5');
      expect(ok.headers()['x-ratelimit-remaining']).toBe(String(i));
    }

    const limited = await api.get('/api/board/limited');
    expect(limited.status()).toBe(429);
    expect((await limited.json()).error.code).toBe('rate_limited');
    const retryAfter = Number(limited.headers()['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(10);

    // toPass() retries the block: the first try is still limited, the next one comes `retry-after` seconds later.
    await expect(async () => {
      const again = await api.get('/api/board/limited');
      expect(again.status()).toBe(200);
    }).toPass({ intervals: [retryAfter * 1000, 1000], timeout: 30_000 });
  });
});
