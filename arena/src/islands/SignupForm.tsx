import { useState, type SubmitEvent } from 'react';
import { api, ApiError } from './api';
import { Field } from './Field';

interface Props {
  next: string;
  passwordRules: string;
}

export default function SignupForm({ next, passwordRules }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api('/api/auth/signup', {
        body: { name: form.get('name'), email: form.get('email'), password: form.get('password') },
      });
      window.location.assign(next);
    } catch (e) {
      if (e instanceof ApiError) {
        setError(e.body.message);
        setFields(e.body.fields ?? {});
      } else setError('Something went wrong. Try again.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate aria-label="Create account">
      {error && (
        <p role="alert" className="rounded-term border border-fail/50 px-3 py-2 text-sm text-fail">
          {error}
        </p>
      )}
      <Field label="Name" name="name" autoComplete="name" required error={fields.name} />
      <Field label="Email" name="email" type="email" autoComplete="email" required error={fields.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint={passwordRules}
        error={fields.password}
      />
      <button type="submit" className="term-btn" disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
      </button>
    </form>
  );
}
