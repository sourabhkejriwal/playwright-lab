import { createHash } from 'node:crypto';
import { test, expect } from '../../fixtures';

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');

const files = {
  contacts: Buffer.from('name,email\nAda,ada@example.test\nGrace,grace@example.test\n'),
  notes: Buffer.from('Retro notes\nShip on Thursday\n'),
  todo: Buffer.from('- write tests\n- fix flake\n- review PR\n- deploy\n'),
  dropped: Buffer.from('sku,qty\nKB-104,2\n'),
};

test.describe('widgets-upload-files', () => {
  test('uploads single, multiple and dropped files, and checks the hashes', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/uploads');
    const uploaded = page.getByRole('region', { name: 'Uploaded files' });
    const table = uploaded.getByRole('table', { name: 'Uploaded files' });
    const row = (name: string) => table.getByRole('row').filter({ hasText: name }).getByRole('cell');
    await expect(table.getByText('No files uploaded yet.')).toBeVisible();

    // A file built in memory: no fixture file on disk needed.
    await page.getByLabel('Contacts file').setInputFiles({
      name: 'contacts.csv',
      mimeType: 'text/csv',
      buffer: files.contacts,
    });
    await expect(uploaded.getByRole('status')).toHaveText('Uploaded contacts.csv.');
    await expect(row('contacts.csv')).toHaveText([
      'contacts.csv',
      `${files.contacts.length} bytes`,
      '3',
      sha256(files.contacts),
    ]);

    // Several files at once on an <input multiple>.
    await page.getByLabel('Attachments').setInputFiles([
      { name: 'notes.txt', mimeType: 'text/plain', buffer: files.notes },
      { name: 'todo.txt', mimeType: 'text/plain', buffer: files.todo },
    ]);
    await expect(uploaded.getByRole('status')).toHaveText('Uploaded notes.txt, todo.txt.');
    await expect(row('notes.txt')).toHaveText([
      'notes.txt',
      `${files.notes.length} bytes`,
      '2',
      sha256(files.notes),
    ]);
    await expect(row('todo.txt')).toHaveText([
      'todo.txt',
      `${files.todo.length} bytes`,
      '4',
      sha256(files.todo),
    ]);

    // A drop zone: build a DataTransfer holding a File inside the page, then dispatch a drop event with it.
    const dataTransfer = await page.evaluateHandle((text) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([text], 'dropped.csv', { type: 'text/csv' }));
      return transfer;
    }, files.dropped.toString());
    await page.getByRole('group', { name: 'Drop zone' }).dispatchEvent('drop', { dataTransfer });
    await expect(row('dropped.csv')).toHaveText([
      'dropped.csv',
      `${files.dropped.length} bytes`,
      '2',
      sha256(files.dropped),
    ]);

    // The API agrees with the table: same files, same hashes.
    const res = await page.request.get('/api/widgets/uploads');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(body.total).toBe(4);
    expect(body.items.map((u: { name: string; sha256: string }) => [u.name, u.sha256])).toEqual([
      ['contacts.csv', sha256(files.contacts)],
      ['notes.txt', sha256(files.notes)],
      ['todo.txt', sha256(files.todo)],
      ['dropped.csv', sha256(files.dropped)],
    ]);
  });
});
