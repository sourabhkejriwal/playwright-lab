import { test, expect } from '../../fixtures';

test.describe('api-unauthenticated', () => {
  // No `account` fixture: the `request` fixture has no cookies and no token.
  test('every board endpoint answers 401 without credentials', async ({ request }) => {
    for (const [method, path] of [
      ['GET', '/api/board/tasks'],
      ['POST', '/api/board/tasks'],
      ['GET', '/api/board/labels'],
      ['POST', '/api/board/reset'],
    ] as const) {
      const res = await request.fetch(path, {
        method,
        data: method === 'POST' ? { title: 'Nope' } : undefined,
      });
      expect(res.status(), `${method} ${path}`).toBe(401);
      expect(await res.json()).toEqual({
        error: { code: 'unauthorized', message: expect.stringContaining('Sign in') },
      });
    }

    // A made-up bearer token is no better than none.
    const forged = await request.get('/api/board/tasks', {
      headers: { authorization: 'Bearer not-a-real-token' },
    });
    expect(forged.status()).toBe(401);
  });

  test('the board page sends anonymous visitors to the login page', async ({ page }) => {
    await page.goto('/apps/board?label=bug');
    await expect(page).toHaveURL('/login?next=%2Fapps%2Fboard%3Flabel%3Dbug');
  });
});
