import { useState, type SubmitEvent } from 'react';
import { api } from '../api';
import { Field } from '../Field';
import { Alert, errorText, fieldErrors } from './shared';

/** Sets a new password with the token from the reset link, then sends the user to log in. */
export default function ResetPasswordForm({
  token,
  passwordRules,
}: {
  token: string;
  passwordRules: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirm')) {
      setFields({ confirm: 'The passwords do not match.' });
      setError('Some fields are invalid.');
      return;
    }
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api('/api/auth/reset-password', { body: { token, password: form.get('password') } });
      window.location.assign('/login?reset=1');
    } catch (e) {
      setError(errorText(e));
      setFields(fieldErrors(e));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label="Choose a new password">
      {error && <Alert>{error}</Alert>}
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint={passwordRules}
        error={fields.password}
      />
      <Field
        label="Confirm new password"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={fields.confirm}
      />
      <button type="submit" className="term-btn" disabled={busy}>
        {busy ? 'Saving…' : 'Set new password'}
      </button>
    </form>
  );
}
