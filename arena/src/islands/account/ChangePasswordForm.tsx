import { useState, type SubmitEvent } from 'react';
import { api } from '../api';
import { Field } from '../Field';
import { Alert, errorText, fieldErrors, Status } from './shared';

/** Current + new password. Other sessions are signed out; this one stays. */
export default function ChangePasswordForm({ passwordRules }: { passwordRules: string }) {
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    setBusy(true);
    setError(null);
    setMessage(null);
    setFields({});
    try {
      const res = await api<{ otherSessionsEnded: number }>('/api/account/password', {
        body: { currentPassword: form.get('currentPassword'), newPassword: form.get('newPassword') },
      });
      formEl.reset();
      setMessage(
        res.otherSessionsEnded
          ? `Password changed. ${res.otherSessionsEnded} other session(s) were signed out.`
          : 'Password changed.',
      );
    } catch (e) {
      setError(errorText(e));
      setFields(fieldErrors(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex max-w-md flex-col gap-4"
      noValidate
      aria-label="Change password"
    >
      {error && <Alert>{error}</Alert>}
      {message && <Status>{message}</Status>}
      <Field
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        required
        error={fields.currentPassword}
      />
      <Field
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        required
        hint={passwordRules}
        error={fields.newPassword}
      />
      <div>
        <button type="submit" className="term-btn" disabled={busy}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </div>
    </form>
  );
}
