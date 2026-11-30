/** Rules shared by the upload form (checked in the browser) and the upload API (checked again on the server). */
export const UPLOAD_MAX_BYTES = 1024 * 1024;
export const UPLOAD_EXTENSIONS = ['.csv', '.txt'] as const;

/** Why a file can't be uploaded, or null when it's fine. Messages are shown as-is in the UI. */
export function uploadProblem(name: string, size: number): { code: string; message: string } | null {
  const lower = name.toLowerCase();
  if (!UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return { code: 'unsupported_type', message: `${name}: only .csv and .txt files are allowed.` };
  }
  if (size > UPLOAD_MAX_BYTES) {
    return { code: 'file_too_large', message: `${name}: files must be 1 MB or smaller.` };
  }
  if (size === 0) return { code: 'empty_file', message: `${name}: the file is empty.` };
  return null;
}

/** How the export job moves: queued for the first second, then running until 4 s, then done. */
export const JOB_QUEUED_MS = 1000;
export const JOB_DONE_MS = 4000;

/** How many calls per key the flaky endpoint fails before it answers. */
export const FLAKY_FAILURES = 2;
