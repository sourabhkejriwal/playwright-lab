import { randomUUID } from 'node:crypto';
import { test, expect } from '../../fixtures';

test.describe('api-idempotent-post', () => {
  test('a retried POST with the same Idempotency-Key creates one task', async ({ page, account: _ }) => {
    const api = page.request;
    const key = randomUUID();
    const data = { title: 'Ship the release', priority: 'high' };

    const first = await api.post('/api/board/tasks', { headers: { 'idempotency-key': key }, data });
    expect(first.status()).toBe(201);
    const task = await first.json();

    // Same key, same body: as if the first response had been lost and the client retried.
    const retry = await api.post('/api/board/tasks', { headers: { 'idempotency-key': key }, data });
    expect(retry.status()).toBe(201);
    expect(retry.headers()['idempotent-replayed']).toBe('true');
    expect((await retry.json()).id).toBe(task.id);

    const list = await api.get('/api/board/tasks', { params: { q: 'Ship the release' } });
    expect((await list.json()).total).toBe(1);
    expect(list.headers()['x-total-count']).toBe('1');

    // Reusing the key for a different request is a client bug, and the API says so.
    const misuse = await api.post('/api/board/tasks', {
      headers: { 'idempotency-key': key },
      data: { title: 'Something else' },
    });
    expect(misuse.status()).toBe(409);
    expect((await misuse.json()).error.code).toBe('idempotency_key_reused');

    // Without a key every POST is a new task.
    await api.post('/api/board/tasks', { data });
    expect(
      (await (await api.get('/api/board/tasks', { params: { q: 'Ship the release' } })).json()).total,
    ).toBe(2);
  });
});
