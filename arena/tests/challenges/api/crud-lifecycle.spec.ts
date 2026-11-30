import { test, expect } from '../../fixtures';

test.describe('api-crud-lifecycle', () => {
  test('create, read, update and delete a task', async ({ page, account: _ }) => {
    // After the `account` fixture, page.request carries the new user's session cookie.
    const api = page.request;

    const created = await api.post('/api/board/tasks', {
      data: { title: 'Write API tests', labels: ['chore'], priority: 'low' },
    });
    expect(created.status()).toBe(201);
    const task = await created.json();
    expect(task).toMatchObject({ key: 'WEB-13', title: 'Write API tests', status: 'todo', priority: 'low' });
    expect(task.id).toMatch(/^tsk_/);
    const location = created.headers()['location'];
    expect(location).toBe(`/api/board/tasks/${task.id}`);

    const read = await api.get(location!);
    expect(read.ok()).toBeTruthy();
    expect(await read.json()).toEqual(task);

    const updated = await api.patch(location!, { data: { priority: 'urgent', assignee: 'kenji' } });
    expect(updated.status()).toBe(200);
    expect(await updated.json()).toMatchObject({
      title: 'Write API tests',
      priority: 'urgent',
      assignee: 'kenji',
    });

    const list = await api.get('/api/board/tasks', { params: { assignee: 'kenji', pageSize: 50 } });
    expect((await list.json()).items.map((t: { key: string }) => t.key)).toContain('WEB-13');

    const deleted = await api.delete(location!);
    expect(deleted.status()).toBe(204);
    expect(await deleted.text()).toBe('');

    const gone = await api.get(location!);
    expect(gone.status()).toBe(404);
    expect((await gone.json()).error.code).toBe('not_found');
  });
});
