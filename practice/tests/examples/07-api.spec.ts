import { test, expect } from '../../support/fixtures';

// API testing with page.request: it shares the logged-in session of the `account` fixture.
// Every endpoint is documented at /docs/api on the arena.
test.describe('task board API', () => {
  test('create, update and delete a task', async ({ page, account: _ }) => {
    const api = page.request;

    const created = await api.post('/api/board/tasks', { data: { title: 'Practise API tests', priority: 'low' } });
    expect(created.status()).toBe(201);
    const task = await created.json();
    expect(task).toMatchObject({ title: 'Practise API tests', status: 'todo' });

    const updated = await api.patch(`/api/board/tasks/${task.id}`, { data: { priority: 'urgent' } });
    expect(await updated.json()).toMatchObject({ priority: 'urgent' });

    // Bad input gets a 422 with an explanation per field.
    const invalid = await api.post('/api/board/tasks', { data: { title: '' } });
    expect(invalid.status()).toBe(422);
    expect((await invalid.json()).error.fields).toHaveProperty('title');

    expect((await api.delete(`/api/board/tasks/${task.id}`)).status()).toBe(204);
    expect((await api.get(`/api/board/tasks/${task.id}`)).status()).toBe(404);
  });
});
