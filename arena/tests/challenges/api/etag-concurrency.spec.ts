import { test, expect } from '../../fixtures';

test.describe('api-etag-concurrency', () => {
  test('a stale If-Match is refused with 412', async ({ page, account: _ }) => {
    const api = page.request;
    const { items } = await (await api.get('/api/board/tasks', { params: { q: 'WEB-2' } })).json();
    const url = `/api/board/tasks/${items[0].id}`;

    // Two editors read the same version of the task.
    const read = await api.get(url);
    const etag = read.headers()['etag']!;
    // Behind a compressing CDN (Vercel, Cloudflare) a strong ETag "v1" arrives weakened as W/"v1".
    expect(etag).toMatch(/^(W\/)?"v1"$/);

    // Nothing changed yet, so a conditional GET answers 304 Not Modified.
    expect((await api.get(url, { headers: { 'if-none-match': etag } })).status()).toBe(304);

    // The first editor saves with If-Match: it matches, so the write goes through and the ETag moves on.
    const first = await api.patch(url, { headers: { 'if-match': etag }, data: { priority: 'high' } });
    expect(first.status()).toBe(200);
    expect(first.headers()['etag']).toMatch(/^(W\/)?"v2"$/);

    // The second editor still holds "v1": the server refuses instead of silently overwriting.
    const second = await api.patch(url, { headers: { 'if-match': etag }, data: { priority: 'low' } });
    expect(second.status()).toBe(412);
    expect((await second.json()).error.code).toBe('precondition_failed');
    expect(second.headers()['etag']).toMatch(/^(W\/)?"v2"$/);

    // Nothing was lost; retrying with the fresh ETag works.
    expect((await (await api.get(url)).json()).priority).toBe('high');
    const retry = await api.patch(url, { headers: { 'if-match': '"v2"' }, data: { priority: 'low' } });
    expect(retry.status()).toBe(200);
    expect(await retry.json()).toMatchObject({ priority: 'low', version: 3 });
  });
});
