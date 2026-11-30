import { useState } from 'react';
import { Panel, Status, ready } from './ui';

const PREPARE_MS = 2000;

/** Starts a download the way most apps do: a temporary <a download> pointing at an attachment URL. */
function startDownload(kind: string) {
  const a = document.createElement('a');
  a.href = `/api/widgets/downloads/${kind}`;
  a.download = '';
  document.body.append(a);
  a.click();
  a.remove();
}

const EXPORTS = [
  { kind: 'contacts', label: 'Export contacts (CSV)', note: 'contacts.csv, 5 contacts' },
  { kind: 'settings', label: 'Export settings (JSON)', note: 'settings-export.json, your account settings' },
  { kind: 'notes', label: "Download today's notes", note: "meeting-notes-<today's UTC date>.txt" },
];

function DownloadsLab() {
  const [status, setStatus] = useState('');
  const [preparing, setPreparing] = useState(false);
  const [reportStatus, setReportStatus] = useState('');

  function prepareReport() {
    setPreparing(true);
    setReportStatus('Preparing the annual report…');
    setTimeout(() => {
      startDownload('annual-report');
      setPreparing(false);
      setReportStatus('Your annual report has downloaded.');
    }, PREPARE_MS);
  }

  return (
    <>
      <Panel title="Exports" description="Each button downloads a file the server generates.">
        <ul className="flex flex-col gap-3">
          {EXPORTS.map((e) => (
            <li key={e.kind} className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="app-btn app-btn-secondary"
                onClick={() => {
                  startDownload(e.kind);
                  setStatus(`Started download: ${e.label}.`);
                }}
              >
                {e.label}
              </button>
              <span className="font-mono text-xs text-app-muted">{e.note}</span>
            </li>
          ))}
        </ul>
        <Status>{status}</Status>
      </Panel>
      <Panel
        title="Annual report"
        description="Big reports take a moment: the download starts about two seconds after you click."
      >
        <div>
          <button type="button" className="app-btn" onClick={prepareReport} disabled={preparing}>
            {preparing ? 'Preparing…' : 'Download annual report'}
          </button>
        </div>
        <Status>{reportStatus}</Status>
      </Panel>
    </>
  );
}

export default ready(DownloadsLab);
