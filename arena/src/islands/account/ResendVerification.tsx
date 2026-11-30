import { useState } from 'react';
import { api } from '../api';
import { Alert, errorText, Status } from './shared';

/** The "Resend verification email" button in the unverified-email banner. */
export default function ResendVerification() {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function resend() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const res = await api<{ sentTo: string }>('/api/account/verify-email/resend', { body: {} });
      setMessage(`Verification email sent to ${res.sentTo}.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button type="button" className="term-btn term-btn-quiet" onClick={resend} disabled={busy}>
        Resend verification email
      </button>
      {error && <Alert>{error}</Alert>}
      {message && <Status>{message}</Status>}
    </div>
  );
}
