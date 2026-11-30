import { useState, type SubmitEvent } from 'react';
import { api } from '../api';
import { Field } from '../Field';
import { Alert, errorText, fieldErrors, Status } from './shared';

/** Asks for a reset link. The answer is the same whether or not the account exists. */
export default function ForgotPasswordForm() {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get('email');
    setBusy(true);
    setError(null);
    setMessage(null);
    setFields({});
    try {
      const res = await api<{ message: string }>('/api/auth/forgot-password', { body: { email } });
      setMessage(res.message);
    } catch (e) {
      setError(errorText(e));
      setFields(fieldErrors(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label="Reset password">
      {error && <Alert>{error}</Alert>}
      {message && <Status>{message}</Status>}
      <Field label="Email" name="email" type="email" autoComplete="email" required error={fields.email} />
      <button type="submit" className="term-btn" disabled={busy}>
        {busy ? 'Sending…' : 'Send reset link'}
      </button>
    </form>
  );
}
