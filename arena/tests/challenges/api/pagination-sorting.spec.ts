import type { APIResponse } from '@playwright/test';
import { test, expect } from '../../fixtures';

interface Task {
  id: string;
  key: string;
  priority: string;
  dueDate: string | null;
}

test.describe('api-pagination-sorting', () => {
  test('walk every page, then check each sort order', async ({ page, account: _ }) => {
    const api = page.request;

    const first = await api.get('/api/board/tasks', { params: { pageSize: 5 } });
    expect(first.ok()).toBeTruthy();
    expect(first.headers()['x-total-count']).toBe('12');
    expect(first.headers()['link']).toContain('rel="next"');
    const body = await first.json();
    expect(body).toMatchObject({ page: 1, pageSize: 5, total: 12 });
    expect(body.items).toHaveLength(5);

    // Follow the pages until there is no rel="next" link.
    const seen: string[] = [];
    let url: string | undefined = '/api/board/tasks?pageSize=5';
    while (url) {
      const res: APIResponse = await api.get(url);
      seen.push(...((await res.json()).items as Task[]).map((t) => t.id));
      url = res.headers()['link']?.match(/<([^>]+)>; rel="next"/)?.[1];
    }
    expect(seen).toHaveLength(12);
    expect(new Set(seen).size).toBe(12);

    const lastPage = await api.get('/api/board/tasks', { params: { pageSize: 5, page: 3 } });
    expect((await lastPage.json()).items).toHaveLength(2);

    // Oldest first.
    const created = (await (await api.get('/api/board/tasks?sort=created&order=asc&pageSize=50')).json())
      .items;
    expect(created.map((t: Task) => t.key).slice(0, 3)).toEqual(['WEB-1', 'WEB-2', 'WEB-3']);

    // Most urgent first by default.
    const byPriority: Task[] = (await (await api.get('/api/board/tasks?sort=priority&pageSize=50')).json())
      .items;
    const rank = { urgent: 3, high: 2, medium: 1, low: 0 } as Record<string, number>;
    const ranks = byPriority.map((t) => rank[t.priority]!);
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
    expect(byPriority.slice(0, 2).map((t) => t.key)).toEqual(['WEB-2', 'WEB-6']);

    // Soonest due date first, tasks without one last.
    const byDue: Task[] = (await (await api.get('/api/board/tasks?sort=due&pageSize=50')).json()).items;
    const dates = byDue.map((t) => t.dueDate);
    expect(dates.at(-1)).toBeNull();
    const dated = dates.filter((d): d is string => d !== null);
    expect(dated).toEqual([...dated].sort());
  });
});
