import { useState, type SubmitEvent } from 'react';
import { api, ApiError } from './api';
import { Field } from './Field';

interface Props {
  next: string;
}

type Method = 'totp' | 'email' | 'recovery';

interface LoginResponse {
  mfaRequired?: boolean;
  methods?: Method[];
}

const instructions: Record<Method, string> = {
  totp: 'Enter the 6-digit code from your authenticator app.',
  email: 'Enter the 6-digit code we emailed you.',
  recovery: 'Enter one of the recovery codes you saved when you turned on two-factor authentication.',
};

/** Email + password, then (for accounts with two-factor on) a second step that asks for a code. */
export default function LoginForm({ next }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [methods, setMethods] = useState<Method[] | null>(null);
  const [method, setMethod] = useState<Method>('totp');

  function showError(e: unknown) {
    if (e instanceof ApiError) {
      setError(e.body.message);
      setFields(e.body.fields ?? {});
    } else setError('Something went wrong. Try again.');
  }

  async function sendEmailCode() {
    setError(null);
    setNotice(null);
    try {
      const res = await api<{ sentTo: string }>('/api/auth/mfa/email', { body: {} });
      setNotice(`We sent a code to ${res.sentTo}.`);
    } catch (e) {
      showError(e);
      if (e instanceof ApiError && e.body.code === 'mfa_session_expired') setMethods(null);
    }
  }

  async function switchTo(nextMethod: Method) {
    setMethod(nextMethod);
    setFields({});
    setError(null);
    setNotice(null);
    if (nextMethod === 'email') await sendEmailCode();
  }

  async function onPassword(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const res = await api<LoginResponse>('/api/auth/login', {
        body: { email: form.get('email'), password: form.get('password') },
      });
      if (res.mfaRequired && res.methods?.length) {
        const first: Method = res.methods.includes('totp')
          ? 'totp'
          : res.methods.includes('email')
            ? 'email'
            : 'recovery';
        setMethods(res.methods);
        setMethod(first);
        setBusy(false);
        // Email is the only method: send the code straight away.
        if (first === 'email') await sendEmailCode();
        return;
      }
      window.location.assign(next);
    } catch (e) {
      showError(e);
      setBusy(false);
    }
  }

  async function onCode(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    setNotice(null);
    setFields({});
    try {
      await api('/api/auth/mfa/verify', { body: { method, code: form.get('code') } });
      window.location.assign(next);
    } catch (e) {
      showError(e);
      if (e instanceof ApiError && ['too_many_attempts', 'mfa_session_expired'].includes(e.body.code)) {
        setMethods(null);
      }
      setBusy(false);
    }
  }

  const alert = error && (
    <p role="alert" className="rounded-term border border-fail/50 px-3 py-2 text-sm text-fail">
      {error}
    </p>
  );

  if (methods) {
    return (
      <form onSubmit={onCode} className="flex flex-col gap-4" noValidate aria-labelledby="mfa-heading">
        <h2 id="mfa-heading" className="text-lg text-bright">
          Two-factor authentication
        </h2>
        <p className="text-sm text-muted">{instructions[method]}</p>
        {alert}
        {notice && (
          <p role="status" className="text-sm text-pass">
            {notice}
          </p>
        )}
        <Field
          // A new key per method remounts the input, so autoFocus moves focus to it.
          key={method}
          label={method === 'recovery' ? 'Recovery code' : 'Authentication code'}
          name="code"
          autoComplete="one-time-code"
          inputMode={method === 'recovery' ? 'text' : 'numeric'}
          autoFocus
          required
          error={fields.code}
        />
        <button type="submit" className="term-btn" disabled={busy}>
          {busy ? 'Verifying…' : 'Verify'}
        </button>
        <div className="flex flex-col items-start gap-2 text-sm">
          {method !== 'totp' && methods.includes('totp') && (
            <button type="button" className="text-info underline" onClick={() => switchTo('totp')}>
              Use your authenticator app instead
            </button>
          )}
          {method !== 'email' && methods.includes('email') && (
            <button type="button" className="text-info underline" onClick={() => switchTo('email')}>
              Use email code instead
            </button>
          )}
          {method === 'email' && (
            <button type="button" className="text-info underline" onClick={sendEmailCode}>
              Send a new code
            </button>
          )}
          {method !== 'recovery' && methods.includes('recovery') && (
            <button type="button" className="text-info underline" onClick={() => switchTo('recovery')}>
              Use a recovery code
            </button>
          )}
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={onPassword} className="flex flex-col gap-4" noValidate aria-label="Log in">
      {alert}
      <Field label="Email" name="email" type="email" autoComplete="username" required error={fields.email} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        error={fields.password}
      />
      <button type="submit" className="term-btn" disabled={busy}>
        {busy ? 'Logging in…' : 'Log in'}
      </button>
    </form>
  );
}
