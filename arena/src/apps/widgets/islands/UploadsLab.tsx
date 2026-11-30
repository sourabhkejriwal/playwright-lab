import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ApiError } from '~/islands/api';
import { uploadProblem, UPLOAD_EXTENSIONS } from '../limits';
import { Alert, Panel, Status, ready } from './ui';

interface Upload {
  id: string;
  name: string;
  size: number;
  sha256: string;
  lines: number;
}

async function send(file: File): Promise<Upload> {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch('/api/widgets/uploads', { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new ApiError(
      res.status,
      data.error ?? { code: 'http_error', message: `Upload failed (${res.status}).` },
    );
  return data as Upload;
}

const ACCEPT = UPLOAD_EXTENSIONS.join(',');

function UploadsLab() {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const hidden = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/widgets/uploads?pageSize=100')
      .then((r) => r.json())
      .then((data: { items?: Upload[] }) => setUploads(data.items ?? []))
      .finally(() => setLoaded(true));
  }, []);

  /** Checks every file in the browser first, then uploads the good ones one by one. */
  async function upload(files: File[]) {
    if (files.length === 0) return;
    const problems: string[] = [];
    const ok: File[] = [];
    for (const f of files) {
      const problem = uploadProblem(f.name, f.size);
      if (problem) problems.push(problem.message);
      else ok.push(f);
    }
    setErrors(problems);
    setStatus(ok.length ? `Uploading ${ok.length} file${ok.length === 1 ? '' : 's'}…` : '');
    if (!ok.length) return;
    setBusy(true);
    const done: Upload[] = [];
    for (const f of ok) {
      try {
        done.push(await send(f));
      } catch (e) {
        problems.push(e instanceof ApiError ? e.body.message : `${f.name}: upload failed.`);
      }
    }
    setUploads((list) => [...list, ...done]);
    setErrors([...problems]);
    setStatus(done.length ? `Uploaded ${done.map((d) => d.name).join(', ')}.` : '');
    setBusy(false);
  }

  function fromInput(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';
    void upload(files);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setOver(false);
    void upload([...event.dataTransfer.files]);
  }

  return (
    <>
      <div className="grid gap-5 md:grid-cols-2">
        <Panel title="Import contacts" description="One file. It uploads as soon as you choose it.">
          <label className="flex flex-col gap-1 text-sm">
            Contacts file
            <input type="file" accept={ACCEPT} className="app-input" onChange={fromInput} disabled={busy} />
          </label>
        </Panel>
        <Panel title="Multiple files" description="Choose several files at once.">
          <label className="flex flex-col gap-1 text-sm">
            Attachments
            <input
              type="file"
              accept={ACCEPT}
              multiple
              className="app-input"
              onChange={fromInput}
              disabled={busy}
            />
          </label>
        </Panel>
      </div>

      <Panel
        title="Bulk import"
        description="Drag files from your computer onto the zone, or browse. The real file input is hidden."
      >
        <div
          role="group"
          aria-label="Drop zone"
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
          className={[
            'flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-4 text-center',
            over ? 'border-app-accent bg-app-raised' : 'border-app-line-strong',
          ].join(' ')}
        >
          <p className="text-sm">Drop .csv or .txt files here (1 MB each at most)</p>
          <button type="button" className="app-btn app-btn-secondary" onClick={() => hidden.current?.click()}>
            Browse files
          </button>
          <input
            ref={hidden}
            type="file"
            accept={ACCEPT}
            multiple
            hidden
            data-testid="dropzone-input"
            onChange={fromInput}
          />
        </div>
      </Panel>

      <Panel
        title="Uploaded files"
        description="What the server received: size, line count and SHA-256 of each file."
      >
        {errors.length > 0 && (
          <Alert>
            <p className="font-semibold">Some files were not uploaded:</p>
            <ul className="list-disc pl-5">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </Alert>
        )}
        <Status>{status}</Status>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Uploaded files</caption>
            <thead>
              <tr className="border-b border-app-line">
                <th className="py-1.5 pr-3">File</th>
                <th className="py-1.5 pr-3">Size</th>
                <th className="py-1.5 pr-3">Lines</th>
                <th className="py-1.5">SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((u) => (
                <tr key={u.id} className="border-b border-app-line align-top">
                  <td className="py-1.5 pr-3 font-medium">{u.name}</td>
                  <td className="py-1.5 pr-3 whitespace-nowrap">{u.size} bytes</td>
                  <td className="py-1.5 pr-3">{u.lines}</td>
                  <td className="py-1.5 font-mono text-xs break-all">{u.sha256}</td>
                </tr>
              ))}
              {loaded && uploads.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-app-muted">
                    No files uploaded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

export default ready(UploadsLab);
