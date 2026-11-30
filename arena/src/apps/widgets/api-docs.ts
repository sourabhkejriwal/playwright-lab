import type { ApiDocGroup } from '~/lib/registry';

const job = {
  id: 'job_Qm2v…',
  dataset: 'orders',
  status: 'running',
  progress: 42,
  createdAt: '2026-11-30T09:15:00.000Z',
  downloadUrl: null,
};

export const apiDocs: ApiDocGroup = {
  id: 'widgets',
  title: 'Widget Lab',
  description:
    'Uploads (metadata only), a deliberately flaky endpoint, export jobs to poll, generated downloads and a slow inventory list. Everything is scoped to the signed-in user.',
  order: 50,
  endpoints: [
    {
      method: 'GET',
      path: '/api/widgets/uploads',
      summary: 'Your uploads, oldest first.',
      params: { page: 'Page number, from 1 (default 1).', pageSize: 'Items per page, 1–100 (default 20).' },
      response: {
        items: [
          {
            id: 'upl_8Kx…',
            name: 'contacts.csv',
            size: 58,
            sha256: '3f1c…',
            lines: 3,
            contentType: 'text/csv',
            createdAt: '2026-11-30T09:12:00.000Z',
          },
        ],
        page: 1,
        pageSize: 20,
        total: 1,
      },
      statuses: { 200: 'The page of uploads.', 401: 'Not signed in.', 422: 'Invalid page or pageSize.' },
    },
    {
      method: 'POST',
      path: '/api/widgets/uploads',
      summary:
        'Upload one .csv or .txt file (1 MB at most) as multipart/form-data in a field named `file`. Only its name, size, line count and SHA-256 are stored.',
      body: 'multipart/form-data: file=@contacts.csv',
      response: {
        id: 'upl_8Kx…',
        name: 'contacts.csv',
        size: 58,
        sha256: '3f1c…',
        lines: 3,
        contentType: 'text/csv',
        createdAt: '2026-11-30T09:12:00.000Z',
      },
      statuses: {
        201: 'Stored.',
        400: 'Not multipart (`multipart_required`) or unreadable (`invalid_multipart`).',
        401: 'Not signed in.',
        422: '`unsupported_type`, `file_too_large`, `empty_file`, or `validation_failed` when no file was sent.',
      },
    },
    {
      method: 'GET',
      path: '/api/widgets/flaky',
      summary:
        'Exchange rates from a service that fails the first two calls for each key (per user) with 503, then succeeds. A new key, or a reset, starts over.',
      params: { key: 'Counter key: 1–40 characters of a–z, 0–9 and -.' },
      response: {
        key: 'rates',
        attempt: 3,
        base: 'EUR',
        asOf: '2026-01-15',
        rates: { USD: 1.0842, GBP: 0.8517, JPY: 162.38, CHF: 0.9411 },
      },
      statuses: {
        200: 'Third call or later for this key.',
        401: 'Not signed in.',
        422: 'Missing or invalid key.',
        503: 'First or second call: `service_unavailable`, with `retry-after: 1`.',
      },
    },
    {
      method: 'POST',
      path: '/api/widgets/jobs',
      summary:
        'Start an export job. It is queued for about 1 s, then running with a progress percentage, then done at about 4 s.',
      body: { dataset: 'orders' },
      response: { ...job, status: 'queued', progress: 0 },
      statuses: { 201: 'Job created.', 401: 'Not signed in.', 422: 'Unknown dataset.' },
    },
    {
      method: 'GET',
      path: '/api/widgets/jobs/{id}',
      summary:
        'Poll a job: `queued` → `running` (progress 1–99) → `done` (progress 100, with a downloadUrl).',
      params: { id: 'Job id from POST /api/widgets/jobs.' },
      response: job,
      statuses: { 200: 'Current state.', 401: 'Not signed in.', 404: 'No such job for this user.' },
    },
    {
      method: 'GET',
      path: '/api/widgets/jobs/{id}/download',
      summary: 'The finished export as CSV (`orders-export.csv`).',
      params: { id: 'Job id.' },
      statuses: {
        200: 'CSV attachment.',
        401: 'Not signed in.',
        404: 'No such job for this user.',
        409: '`job_not_ready`: still queued or running.',
      },
    },
    {
      method: 'GET',
      path: '/api/widgets/downloads/{file}',
      summary:
        "A generated file, sent as an attachment: `contacts` (contacts.csv), `settings` (settings-export.json), `notes` (meeting-notes-<today's UTC date>.txt) or `annual-report` (annual-report.csv).",
      params: { file: 'contacts, settings, notes or annual-report.' },
      statuses: { 200: 'The file.', 401: 'Not signed in.', 404: 'Unknown file.' },
    },
    {
      method: 'GET',
      path: '/api/widgets/inventory',
      summary:
        'A small, fixed product list, answered after a delay, for practising spinners and loading states.',
      params: { delayMs: 'How long to wait before answering, 0–5000 (default 1500).' },
      response: { items: [{ sku: 'KB-104', name: 'Mechanical keyboard', stock: 42 }] },
      statuses: { 200: 'The items.', 401: 'Not signed in.', 422: 'Invalid delayMs.' },
    },
    {
      method: 'POST',
      path: '/api/widgets/reset',
      summary: 'Forget your uploads, flaky-endpoint counters and export jobs.',
      response: { ok: true },
      statuses: { 200: 'Reset.', 401: 'Not signed in.' },
    },
  ],
};
