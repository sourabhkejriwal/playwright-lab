import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '~/islands/api';
import { Alert, Panel, Status, ready } from './ui';

interface Rates {
  key: string;
  attempt: number;
  base: string;
  asOf: string;
  rates: Record<string, number>;
}

interface Props {
  /** Counter key for the flaky endpoint (from ?key=), so a learner can start over without a reset. */
  flakyKey: string;
}

function NetworkLab({ flakyKey }: Props) {
  return (
    <>
      <FlakyRates flakyKey={flakyKey} />
      <ExportJob />
    </>
  );
}

/** Loads on mount. The endpoint answers 503 twice per key, so the first load and the first retry fail. */
function FlakyRates({ flakyKey }: Props) {
  const [rates, setRates] = useState<Rates | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [attempts, setAttempts] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    setAttempts((n) => n + 1);
    try {
      setRates(await api<Rates>(`/api/widgets/flaky?key=${encodeURIComponent(flakyKey)}`));
    } catch (e) {
      setError(e instanceof ApiError ? `${e.status}: ${e.body.message}` : 'Network error.');
    } finally {
      setLoading(false);
    }
  }, [flakyKey]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <Panel
      title="Exchange rates"
      description={
        <>
          Served by <code className="font-mono text-xs">GET /api/widgets/flaky?key={flakyKey}</code>, which
          fails twice before it works.
        </>
      }
    >
      {loading && <p className="text-sm text-app-muted">Loading rates…</p>}
      {error && (
        <Alert>
          <p className="font-semibold">Couldn't load exchange rates</p>
          <p>{error}</p>
        </Alert>
      )}
      {rates && (
        <table className="w-full max-w-sm text-left text-sm">
          <caption className="mb-1 text-left text-app-muted">
            1 {rates.base} on {rates.asOf}
          </caption>
          <thead>
            <tr className="border-b border-app-line">
              <th className="py-1">Currency</th>
              <th className="py-1 text-right">Rate</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(rates.rates).map(([code, rate]) => (
              <tr key={code} className="border-b border-app-line">
                <td className="py-1">{code}</td>
                <td className="py-1 text-right font-mono">{rate.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {error && !loading && (
        <div>
          <button type="button" className="app-btn" onClick={() => void load()}>
            Retry
          </button>
        </div>
      )}
      <Status>{rates ? `Rates loaded after ${attempts} attempt${attempts === 1 ? '' : 's'}.` : ''}</Status>
    </Panel>
  );
}

interface Job {
  id: string;
  status: 'queued' | 'running' | 'done';
  progress: number;
  downloadUrl: string | null;
}

/** Starts an export job and polls it every half second until it's done. */
function ExportJob() {
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function poll(id: string) {
    timer.current = setTimeout(async () => {
      try {
        const next = await api<Job>(`/api/widgets/jobs/${id}`);
        setJob(next);
        if (next.status !== 'done') poll(id);
      } catch {
        setError('Lost track of the export job.');
      }
    }, 500);
  }

  async function start() {
    clearTimeout(timer.current);
    setError('');
    try {
      const created = await api<Job>('/api/widgets/jobs', { body: { dataset: 'orders' } });
      setJob(created);
      poll(created.id);
    } catch {
      setError('Could not start the export.');
    }
  }

  const running = job !== null && job.status !== 'done';
  const label = !job
    ? ''
    : job.status === 'queued'
      ? 'Export queued…'
      : job.status === 'running'
        ? `Exporting orders: ${job.progress}%`
        : 'Export ready.';

  return (
    <Panel
      title="Order export"
      description="The export runs as a background job: queued, then running with a percentage, then done (about 4 s)."
    >
      <div>
        <button type="button" className="app-btn" onClick={() => void start()} disabled={running}>
          Export orders
        </button>
      </div>
      {job && (
        <div className="flex flex-col gap-1">
          <div
            role="progressbar"
            aria-label="Export progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={job.progress}
            className="h-2.5 w-full overflow-hidden rounded-full bg-app-raised"
          >
            <div className="h-full bg-app-accent" style={{ width: `${job.progress}%` }} />
          </div>
          <p className="font-mono text-xs text-app-muted">job {job.id}</p>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      <Status>{label}</Status>
      {job?.downloadUrl && (
        <p>
          <a href={job.downloadUrl} download>
            Download orders-export.csv
          </a>
        </p>
      )}
    </Panel>
  );
}

export default ready(NetworkLab);
