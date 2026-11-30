import { test, expect } from '../../fixtures';

test.describe('api-validation-errors', () => {
  test('bad input gets the right status code and a useful error', async ({ page, account: _ }) => {
    const api = page.request;

    // 422: valid JSON, invalid fields. Every invalid field is named in error.fields.
    const empty = await api.post('/api/board/tasks', { data: { title: '   ' } });
    expect(empty.status()).toBe(422);
    expect(await empty.json()).toEqual({
      error: {
        code: 'validation_failed',
        message: 'Some fields are invalid.',
        fields: { title: 'Enter a title.' },
      },
    });

    const several = await api.post('/api/board/tasks', {
      data: { title: 'x'.repeat(121), priority: 'critical', dueDate: '2026-02-30' },
    });
    expect(several.status()).toBe(422);
    const { fields } = (await several.json()).error;
    expect(Object.keys(fields).sort()).toEqual(['dueDate', 'priority', 'title']);
    expect(fields.title).toBe('Title must be at most 120 characters.');

    // 400: the body is not JSON at all.
    const broken = await api.post('/api/board/tasks', {
      headers: { 'content-type': 'application/json' },
      // A Buffer is sent as raw bytes; a string or an object would be serialised as JSON for us.
      data: Buffer.from('{"title": "unterminated'),
    });
    expect(broken.status()).toBe(400);
    expect((await broken.json()).error.code).toBe('invalid_json');

    // Query parameters are validated too.
    const tooBig = await api.get('/api/board/tasks?pageSize=500');
    expect(tooBig.status()).toBe(422);
    expect((await tooBig.json()).error.fields.pageSize).toBe('Page size must be at most 50.');

    // 404 for an id that does not exist (or belongs to someone else).
    const missing = await api.get('/api/board/tasks/tsk_does_not_exist');
    expect(missing.status()).toBe(404);
    expect((await missing.json()).error.code).toBe('not_found');
  });
});
