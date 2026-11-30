import { useState, type SubmitEvent } from 'react';
import { api } from '../api';
import { Field } from '../Field';
import { Alert, errorText, fieldErrors, formatTime, Status } from './shared';

interface TokenInfo {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** Personal API tokens: create (shown once), list with last use, revoke. */
export default function ApiTokens({ initial }: { initial: TokenInfo[] }) {
  const [tokens, setTokens] = useState<TokenInfo[]>(initial);
  const [created, setCreated] = useState<{ name: string; token: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  async function create(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const name = new FormData(formEl).get('name');
    setBusy(true);
    setError(null);
    setMessage(null);
    setFields({});
    try {
      const res = await api<TokenInfo & { token: string }>('/api/tokens', { body: { name } });
      const { token, ...info } = res;
      setTokens((list) => [info, ...list]);
      setCreated({ name: info.name, token });
      formEl.reset();
    } catch (e) {
      setError(errorText(e));
      setFields(fieldErrors(e));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(token: TokenInfo) {
    setError(null);
    setMessage(null);
    try {
      await api(`/api/tokens/${encodeURIComponent(token.id)}`, { method: 'DELETE' });
      setTokens((list) => list.filter((t) => t.id !== token.id));
      if (created?.name === token.name) setCreated(null);
      setMessage(`Token "${token.name}" revoked.`);
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="font-prose text-sm text-muted">
        Call the API as yourself with <code className="text-purple">Authorization: Bearer &lt;token&gt;</code>
        . Tokens don't expire; revoke the ones you no longer use.
      </p>
      {error && <Alert>{error}</Alert>}
      {message && <Status>{message}</Status>}
      <form
        onSubmit={create}
        className="flex max-w-md flex-col gap-3"
        noValidate
        aria-label="Create API token"
      >
        <Field
          label="Token name"
          name="name"
          placeholder="e.g. ci"
          maxLength={60}
          required
          error={fields.name}
        />
        <div>
          <button type="submit" className="term-btn" disabled={busy}>
            Create token
          </button>
        </div>
      </form>

      {created && (
        <div
          role="region"
          aria-labelledby="new-token-h"
          className="rounded-term border border-pending/60 bg-raised p-4"
        >
          <h3 id="new-token-h" className="text-bright">
            Copy your new token
          </h3>
          <p className="mt-1 font-prose text-sm text-muted">This is the only time it is shown.</p>
          <label htmlFor="new-token" className="sr-only">
            New API token
          </label>
          <input
            id="new-token"
            readOnly
            value={created.token}
            className="term-input mt-3 font-mono"
            onFocus={(e) => e.currentTarget.select()}
          />
          <button type="button" className="term-btn term-btn-quiet mt-3" onClick={() => setCreated(null)}>
            Done
          </button>
        </div>
      )}

      {tokens.length === 0 ? (
        <p className="text-sm text-dim">No API tokens yet.</p>
      ) : (
        <ul
          aria-label="API tokens"
          className="flex flex-col divide-y divide-line rounded-term border border-line"
        >
          {tokens.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-bright">{t.name}</p>
                <p className="text-xs text-dim">
                  created {formatTime(t.createdAt)} · last used {formatTime(t.lastUsedAt)}
                </p>
              </div>
              <button
                type="button"
                className="term-btn term-btn-quiet"
                aria-label={`Revoke token ${t.name}`}
                onClick={() => revoke(t)}
              >
                Revoke
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
