import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api, ApiError } from '~/islands/api';
import { ROUTING_CODES, accountNumberError, maskAccount, type PayeeJson } from '../shared';
import { ErrorMessage, Field, StatusMessage, controlProps, useFieldIds, useHydrated } from './ui';

interface Props {
  payees: PayeeJson[];
}

type Values = { name: string; accountNumber: string; routingCode: string; nickname: string };
type Errors = Partial<Record<keyof Values, string>>;
const EMPTY: Values = { name: '', accountNumber: '', routingCode: '', nickname: '' };
const ACCOUNT_HINT = '8 digits. The last digit is a check digit, so a typo is caught before you pay.';

function validate(v: Values): Errors {
  const e: Errors = {};
  const name = v.name.trim();
  if (!name) e.name = 'Enter the payee name.';
  else if (name.length < 2) e.name = 'Enter the full name (at least 2 characters).';
  else if (name.length > 60) e.name = 'Keep the name under 60 characters.';
  const account = accountNumberError(v.accountNumber.trim());
  if (account) e.accountNumber = account;
  if (!ROUTING_CODES.some((r) => r.code === v.routingCode)) e.routingCode = 'Choose a routing code.';
  if (v.nickname.trim().length > 30) e.nickname = 'Keep the nickname under 30 characters.';
  return e;
}

const sortByName = (list: PayeeJson[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));

export default function Payees(props: Props) {
  const hydrated = useHydrated();
  const [payees, setPayees] = useState(props.payees);
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<PayeeJson | null>(null);
  const [deleting, setDeleting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const ids = {
    name: useFieldIds(),
    accountNumber: useFieldIds(),
    routingCode: useFieldIds(),
    nickname: useFieldIds(),
  };

  useEffect(() => {
    if (toDelete && !dialog.current?.open) dialog.current?.showModal();
  }, [toDelete]);

  function set<K extends keyof Values>(key: K, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function focusFirst(found: Errors) {
    const first = (Object.keys(ids) as (keyof Values)[]).find((k) => found[k]);
    if (first) document.getElementById(ids[first].id)?.focus();
  }

  async function onSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    setError(null);
    const found = validate(values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      focusFirst(found);
      return;
    }
    setBusy(true);
    try {
      const payee = await api<PayeeJson>('/api/bank/payees', {
        body: {
          name: values.name.trim(),
          accountNumber: values.accountNumber.trim(),
          routingCode: values.routingCode,
          nickname: values.nickname.trim() || undefined,
        },
      });
      setPayees((list) => sortByName([...list, payee]));
      setValues(EMPTY);
      setStatus(`${payee.name} was added to your payees.`);
    } catch (e) {
      if (e instanceof ApiError && e.body.fields) {
        setErrors(e.body.fields as Errors);
        focusFirst(e.body.fields as Errors);
      } else setError(e instanceof ApiError ? e.body.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function closeDialog() {
    dialog.current?.close();
    setToDelete(null);
    opener.current?.focus();
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await api(`/api/bank/payees/${toDelete.id}`, { method: 'DELETE' });
      setPayees((list) => list.filter((p) => p.id !== toDelete.id));
      setStatus(`${toDelete.name} was removed from your payees.`);
      dialog.current?.close();
      setToDelete(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.body.message : 'Could not delete the payee. Try again.');
      closeDialog();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
      <section aria-labelledby="payees-h" className="flex min-w-0 flex-col gap-4">
        <h2 id="payees-h" className="text-lg font-semibold">
          Your payees <span className="text-sm font-normal text-app-muted">({payees.length})</span>
        </h2>
        <StatusMessage message={status} />
        <ErrorMessage message={error} />
        {payees.length === 0 ? (
          <p className="app-card p-5 text-sm text-app-muted">You haven’t added any payees yet.</p>
        ) : (
          <ul className="flex flex-col gap-3" aria-label="Payees">
            {payees.map((p) => (
              <li key={p.id} className="app-card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="text-sm text-app-muted">
                    {p.nickname && <span>{p.nickname} · </span>}
                    {p.bankName} · {p.routingCode} · {maskAccount(p.accountNumber)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a
                    href={`/apps/bank/transfers?payee=${encodeURIComponent(p.id)}`}
                    className="app-btn app-btn-secondary text-app-text! no-underline"
                    aria-label={`Pay ${p.name}`}
                  >
                    Pay
                  </a>
                  <button
                    type="button"
                    className="app-btn app-btn-secondary text-app-danger!"
                    aria-label={`Delete ${p.name}`}
                    disabled={!hydrated}
                    onClick={(e) => {
                      opener.current = e.currentTarget;
                      setToDelete(p);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form
        onSubmit={onSubmit}
        noValidate
        aria-labelledby="add-payee-h"
        className="app-card flex flex-col gap-4 p-5"
      >
        <h2 id="add-payee-h" className="text-lg font-semibold">
          Add a payee
        </h2>
        <fieldset disabled={!hydrated} className="flex min-w-0 flex-col gap-4">
          <Field ids={ids.name} label="Full name" error={errors.name}>
            <input
              {...controlProps(ids.name, errors.name)}
              className="app-input"
              autoComplete="off"
              value={values.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </Field>
          <Field
            ids={ids.accountNumber}
            label="Account number"
            error={errors.accountNumber}
            hint={ACCOUNT_HINT}
          >
            <input
              {...controlProps(ids.accountNumber, errors.accountNumber, ACCOUNT_HINT)}
              className="app-input font-mono"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={values.accountNumber}
              onChange={(e) => set('accountNumber', e.target.value)}
            />
          </Field>
          <Field ids={ids.routingCode} label="Routing code" error={errors.routingCode}>
            <select
              {...controlProps(ids.routingCode, errors.routingCode)}
              className="app-input"
              value={values.routingCode}
              onChange={(e) => set('routingCode', e.target.value)}
            >
              <option value="">Choose the payee’s bank</option>
              {ROUTING_CODES.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} · {r.bank}
                </option>
              ))}
            </select>
          </Field>
          <Field ids={ids.nickname} label="Nickname (optional)" error={errors.nickname}>
            <input
              {...controlProps(ids.nickname, errors.nickname)}
              className="app-input"
              autoComplete="off"
              value={values.nickname}
              onChange={(e) => set('nickname', e.target.value)}
            />
          </Field>
        </fieldset>
        <button type="submit" className="app-btn self-start" disabled={!hydrated || busy}>
          {busy ? 'Adding…' : 'Add payee'}
        </button>
      </form>

      <dialog
        ref={dialog}
        aria-labelledby="delete-h"
        aria-describedby="delete-desc"
        className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-xl border border-app-line bg-app-surface p-6 text-app-text backdrop:bg-app-text/50"
        onCancel={(e) => {
          e.preventDefault();
          closeDialog();
        }}
      >
        <h2 id="delete-h" className="text-lg font-semibold">
          Delete payee?
        </h2>
        <p id="delete-desc" className="mt-2 text-sm text-app-muted">
          {toDelete?.name} will be removed from your payees. Past transfers stay in your history.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            className="app-btn app-btn-secondary"
            onClick={closeDialog}
            disabled={deleting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="app-btn app-btn-danger"
            onClick={() => void confirmDelete()}
            disabled={deleting}
          >
            {deleting ? 'Deleting…' : 'Delete payee'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
