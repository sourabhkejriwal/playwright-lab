import { useState, type SubmitEvent } from 'react';
import { api } from '../api';
import { Field } from '../Field';
import { Alert, errorText, fieldErrors, PasswordDialog, Status } from './shared';

interface SecurityState {
  totpEnabled: boolean;
  emailOtpEnabled: boolean;
  recoveryCodesRemaining: number;
}

interface Props {
  initial: SecurityState;
  email: string;
}

interface EnableResponse {
  user: { totpEnabled: boolean; emailOtpEnabled: boolean };
  recoveryCodes: string[] | null;
}

type DialogKind = 'disable-totp' | 'disable-email' | 'regenerate';

const dialogs: Record<DialogKind, { title: string; description: string; confirmLabel: string }> = {
  'disable-totp': {
    title: 'Turn off the authenticator app',
    description: 'Enter your password to stop asking for authenticator codes when you sign in.',
    confirmLabel: 'Turn off',
  },
  'disable-email': {
    title: 'Turn off email codes',
    description: 'Enter your password to stop sending sign-in codes by email.',
    confirmLabel: 'Turn off',
  },
  regenerate: {
    title: 'Regenerate recovery codes',
    description: 'Your current recovery codes will stop working. Enter your password to get 10 new ones.',
    confirmLabel: 'Regenerate',
  },
};

export function summary(s: Pick<SecurityState, 'totpEnabled' | 'emailOtpEnabled'>): string {
  const methods = [s.totpEnabled && 'authenticator app', s.emailOtpEnabled && 'email'].filter(Boolean);
  return methods.length ? `On (${methods.join(', ')})` : 'Off';
}

/** Opt-in two-factor authentication: authenticator app (TOTP), email codes and recovery codes. */
export default function TwoFactorSettings({ initial, email }: Props) {
  const [state, setState] = useState<SecurityState>(initial);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [emailSentTo, setEmailSentTo] = useState<string | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const anyOn = state.totpEnabled || state.emailOtpEnabled;

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    setFields({});
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
      setFields(fieldErrors(e));
    } finally {
      setBusy(false);
    }
  }

  function afterEnable(res: EnableResponse, what: string) {
    setState((s) => ({
      totpEnabled: res.user.totpEnabled,
      emailOtpEnabled: res.user.emailOtpEnabled,
      recoveryCodesRemaining: res.recoveryCodes ? res.recoveryCodes.length : s.recoveryCodesRemaining,
    }));
    setRecoveryCodes(res.recoveryCodes);
    setMessage(
      res.recoveryCodes
        ? `${what} turned on. Save your recovery codes below.`
        : `${what} turned on. Your existing recovery codes still work.`,
    );
  }

  const startTotp = () =>
    run(async () => {
      setTotpSetup(await api<{ secret: string; qrDataUrl: string }>('/api/account/totp/setup', { body: {} }));
    });

  const enableTotp = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get('code');
    return run(async () => {
      const res = await api<EnableResponse>('/api/account/totp/enable', { body: { code } });
      setTotpSetup(null);
      afterEnable(res, 'Authenticator app');
    });
  };

  const startEmail = () =>
    run(async () => {
      const res = await api<{ sentTo: string }>('/api/account/email-otp/start', { body: {} });
      setEmailSentTo(res.sentTo);
      setMessage(`We sent a 6-digit code to ${res.sentTo}.`);
    });

  const enableEmail = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get('code');
    return run(async () => {
      const res = await api<EnableResponse>('/api/account/email-otp/enable', { body: { code } });
      setEmailSentTo(null);
      afterEnable(res, 'Email codes');
    });
  };

  async function confirmDialog(password: string) {
    if (dialog === 'regenerate') {
      const res = await api<{ recoveryCodes: string[] }>('/api/account/recovery-codes', {
        body: { password },
      });
      setRecoveryCodes(res.recoveryCodes);
      setState((s) => ({ ...s, recoveryCodesRemaining: res.recoveryCodes.length }));
      setMessage('New recovery codes created. The old ones no longer work.');
    } else {
      const path = dialog === 'disable-totp' ? '/api/account/totp/disable' : '/api/account/email-otp/disable';
      const res = await api<EnableResponse>(path, { body: { password } });
      const off = !res.user.totpEnabled && !res.user.emailOtpEnabled;
      setState((s) => ({
        totpEnabled: res.user.totpEnabled,
        emailOtpEnabled: res.user.emailOtpEnabled,
        recoveryCodesRemaining: off ? 0 : s.recoveryCodesRemaining,
      }));
      if (off) setRecoveryCodes(null);
      setMessage(dialog === 'disable-totp' ? 'Authenticator app turned off.' : 'Email codes turned off.');
    }
    setError(null);
    setDialog(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm" id="mfa-status">
        Two-factor authentication:{' '}
        <strong className={anyOn ? 'text-pass' : 'text-pending'}>{summary(state)}</strong>
      </p>
      <p className="-mt-4 font-prose text-sm text-muted">
        Optional. When it is on, signing in asks for a code after your password.
      </p>
      {error && <Alert>{error}</Alert>}
      {message && <Status>{message}</Status>}

      {recoveryCodes && (
        <div
          role="region"
          aria-labelledby="recovery-new-h"
          className="rounded-term border border-pending/60 bg-raised p-4"
        >
          <h3 id="recovery-new-h" className="text-bright">
            Save your recovery codes
          </h3>
          <p className="mt-1 font-prose text-sm text-muted">
            Each code signs you in once if you can't get a code. This is the only time they are shown.
          </p>
          <ul
            aria-label="Recovery codes"
            className="mt-3 grid grid-cols-2 gap-2 text-sm text-bright sm:grid-cols-5"
          >
            {recoveryCodes.map((code) => (
              <li key={code} className="font-mono">
                {code}
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="term-btn term-btn-quiet mt-4"
            onClick={() => setRecoveryCodes(null)}
          >
            I've saved my recovery codes
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <h3 className="text-bright">Authenticator app</h3>
        {state.totpEnabled ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-pass">✓ On</span>
            <button
              type="button"
              className="term-btn term-btn-quiet"
              onClick={() => setDialog('disable-totp')}
            >
              Turn off authenticator app
            </button>
          </div>
        ) : totpSetup ? (
          <div className="flex flex-col gap-4" role="group" aria-label="Authenticator app setup">
            <ol className="list-decimal space-y-1 pl-5 font-prose text-sm text-muted">
              <li>Scan the QR code with an authenticator app (Google Authenticator, 1Password, Authy…).</li>
              <li>Enter the 6-digit code it shows.</li>
            </ol>
            <img
              src={totpSetup.qrDataUrl}
              alt="QR code for your authenticator app"
              width={180}
              height={180}
              className="rounded-term bg-bright p-2"
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="totp-key" className="text-sm text-text">
                Can't scan? Enter this key
              </label>
              <input
                id="totp-key"
                readOnly
                value={totpSetup.secret}
                aria-label="Setup key"
                className="term-input font-mono text-xs sm:text-sm"
                onFocus={(e) => e.currentTarget.select()}
              />
              <p className="text-xs text-dim">
                Account: {email} · type: time-based · 6 digits · 30 seconds · SHA1
              </p>
            </div>
            <form onSubmit={enableTotp} className="flex flex-col gap-3" noValidate>
              <Field
                label="Authentication code"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                error={fields.code}
              />
              <div className="flex flex-wrap gap-3">
                <button type="submit" className="term-btn" disabled={busy}>
                  Activate authenticator app
                </button>
                <button type="button" className="term-btn term-btn-quiet" onClick={() => setTotpSetup(null)}>
                  Cancel setup
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div>
            <button type="button" className="term-btn" onClick={startTotp} disabled={busy}>
              Set up authenticator app
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <h3 className="text-bright">Email codes</h3>
        {state.emailOtpEnabled ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-pass">✓ On, codes go to {email}</span>
            <button
              type="button"
              className="term-btn term-btn-quiet"
              onClick={() => setDialog('disable-email')}
            >
              Turn off email codes
            </button>
          </div>
        ) : emailSentTo ? (
          <form onSubmit={enableEmail} className="flex flex-col gap-3" noValidate>
            <p className="font-prose text-sm text-muted">
              Enter the code we sent to {emailSentTo}. It expires in 10 minutes.
            </p>
            <Field
              label="Email code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              error={fields.code}
            />
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="term-btn" disabled={busy}>
                Activate email codes
              </button>
              <button type="button" className="term-btn term-btn-quiet" onClick={startEmail} disabled={busy}>
                Send a new code
              </button>
            </div>
          </form>
        ) : (
          <div>
            <button type="button" className="term-btn" onClick={startEmail} disabled={busy}>
              Enable email codes
            </button>
          </div>
        )}
      </div>

      {anyOn && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <h3 className="text-bright">Recovery codes</h3>
          <p className="text-sm text-muted">{state.recoveryCodesRemaining} of 10 recovery codes left.</p>
          <div>
            <button type="button" className="term-btn term-btn-quiet" onClick={() => setDialog('regenerate')}>
              Regenerate recovery codes
            </button>
          </div>
        </div>
      )}

      {dialog && (
        <PasswordDialog {...dialogs[dialog]} onConfirm={confirmDialog} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}
