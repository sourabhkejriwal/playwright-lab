import { readFile } from 'node:fs/promises';
import { test, expect } from '../../fixtures';

interface Job {
  id: string;
  status: 'queued' | 'running' | 'done';
  progress: number;
  downloadUrl: string | null;
}

test.describe('widgets-export-job', () => {
  test('polls the job API until done, then downloads the export', async ({ page, account: _ }) => {
    const created = await page.request.post('/api/widgets/jobs', { data: { dataset: 'orders' } });
    expect(created.status()).toBe(201);
    const job: Job = await created.json();
    expect(job.status).toBe('queued');

    const early = await page.request.get(`/api/widgets/jobs/${job.id}/download`);
    expect(early.status()).toBe(409);
    expect((await early.json()).error.code).toBe('job_not_ready');

    // expect.poll calls the function until its result matches, waiting between calls.
    // Every answer is recorded so the journey can be checked afterwards.
    const seen: Job[] = [];
    await expect
      .poll(
        async () => {
          const current: Job = await (await page.request.get(`/api/widgets/jobs/${job.id}`)).json();
          seen.push(current);
          return current.status;
        },
        { intervals: [250, 500, 1_000], timeout: 10_000 },
      )
      .toBe('done');

    const running = seen.filter((j) => j.status === 'running');
    expect(running.length).toBeGreaterThan(0);
    for (const j of running) {
      expect(j.progress).toBeGreaterThanOrEqual(1);
      expect(j.progress).toBeLessThanOrEqual(99);
    }

    const done = seen[seen.length - 1]!;
    expect(done.downloadUrl).toBe(`/api/widgets/jobs/${job.id}/download`);
    const file = await page.request.get(done.downloadUrl!);
    expect(file.ok()).toBeTruthy();
    const lines = (await file.text()).trim().split('\n');
    expect(lines[0]).toBe('order_id,customer,total_cents,status');
    expect(lines).toHaveLength(13);
  });

  test('runs the export from the UI', async ({ page, account: _ }) => {
    await page.goto('/apps/widgets/network');
    const exporter = page.getByRole('region', { name: 'Order export' });
    await exporter.getByRole('button', { name: 'Export orders' }).click();

    // The progress bar's value climbs while the page polls; the status says when it's done.
    await expect
      .poll(async () => Number(await exporter.getByRole('progressbar').getAttribute('aria-valuenow')))
      .toBeGreaterThan(0);
    await expect(exporter.getByRole('status')).toHaveText('Export ready.', { timeout: 10_000 });

    const downloadPromise = page.waitForEvent('download');
    await exporter.getByRole('link', { name: 'Download orders-export.csv' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('orders-export.csv');
    expect(await readFile(await download.path(), 'utf8')).toContain('ORD-1001');
  });
});
