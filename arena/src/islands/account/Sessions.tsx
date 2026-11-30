import { useState } from 'react';
import { api } from '../api';
import { Alert, errorText, formatTime, Status } from './shared';

interface SessionInfo {
  id: string;
  userAgent: string | null;
  createdAt: string;
  current: boolean;
}

/** A short description of a user agent: "Chrome on Linux". */
function describe(ua: string | null): string {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Firefox\//.test(ua)
      ? 'Firefox'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : /Playwright|node|undici/i.test(ua)
            ? 'API client'
            : 'Browser';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : null;
  return os ? `${browser} on ${os}` : browser;
}

/** Signed-in sessions of this account, with "Sign out other sessions". */
export default function Sessions({ initial }: { initial: SessionInfo[] }) {
  const [sessions, setSessions] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const others = sessions.filter((s) => !s.current).length;

  async function signOutOthers() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api<{ ended: number }>('/api/account/sessions/revoke-others', { body: {} });
      setSessions((list) => list.filter((s) => s.current));
      setMessage(res.ended ? `Signed out ${res.ended} other session(s).` : 'No other sessions to sign out.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {error && <Alert>{error}</Alert>}
      {message && <Status>{message}</Status>}
      <ul
        aria-label="Active sessions"
        className="flex flex-col divide-y divide-line rounded-term border border-line"
      >
        {sessions.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <span className="text-bright">
              {describe(s.userAgent)}
              {s.current && <span className="ml-2 text-pass">(this device)</span>}
            </span>
            <span className="text-xs text-dim">signed in {formatTime(s.createdAt)}</span>
          </li>
        ))}
      </ul>
      <div>
        <button
          type="button"
          className="term-btn term-btn-quiet"
          onClick={signOutOthers}
          disabled={busy || others === 0}
        >
          Sign out other sessions
        </button>
      </div>
    </div>
  );
}
