import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api, ApiError } from '~/islands/api';
import {
  SECURITY_CODE_THRESHOLD_CENTS,
  amountError,
  formatDateTime,
  formatMoney,
  maskAccount,
  parseAmount,
  type AccountJson,
  type PayeeJson,
  type TransferJson,
} from '../shared';
import { ErrorMessage, Field, StatusMessage, controlProps, useFieldIds, useHydrated } from './ui';

interface Props {
  accounts: AccountJson[];
  payees: PayeeJson[];
  transfers: TransferJson[];
  /** Payee to preselect (from `?payee=<id>`). */
  payeeId?: string;
}

type Step = 'form' | 'review' | 'sending' | 'code' | 'done';
type Values = { fromAccountId: string; payeeId: string; amount: string; note: string };
type Errors = Partial<Record<keyof Values, string>>;
type Completed = { status: 'completed'; transfer: TransferJson; account: AccountJson };
type CodeRequired = { status: 'code_required'; transferId: string; codeExpiresAt: string; sentTo: string };

const STATUS_LABEL: Record<TransferJson['status'], string> = {
  completed: 'Completed',
  code_required: 'Awaiting code',
  failed: 'Stopped',
};

/** Maps API field names onto the form's. */
const API_FIELDS: Record<string, keyof Values> = {
  fromAccountId: 'fromAccountId',
  payeeId: 'payeeId',
  amountCents: 'amount',
  note: 'note',
};

export default function Transfers(props: Props) {
  const hydrated = useHydrated();
  const [accounts, setAccounts] = useState(props.accounts);
  const [transfers, setTransfers] = useState(props.transfers);
  const [step, setStep] = useState<Step>('form');
  const [values, setValues] = useState<Values>({
    fromAccountId: props.accounts[0]?.id ?? '',
    payeeId: props.payees.some((p) => p.id === props.payeeId) ? props.payeeId! : '',
    amount: '',
    note: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<CodeRequired | null>(null);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<Completed | null>(null);

  const ids = {
    fromAccountId: useFieldIds(),
    payeeId: useFieldIds(),
    amount: useFieldIds(),
    note: useFieldIds(),
    code: useFieldIds(),
  };
  const formRef = useRef<HTMLFormElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);

  const account = accounts.find((a) => a.id === values.fromAccountId);
  const payee = props.payees.find((p) => p.id === values.payeeId);
  const amountCents = parseAmount(values.amount) ?? 0;
  const fromHint = account
    ? `${maskAccount(account.accountNumber)} · ${formatMoney(account.availableCents)} available`
    : undefined;

  useEffect(() => {
    if (step === 'review') reviewHeading.current?.focus();
    if (step === 'code') codeInput.current?.focus();
  }, [step]);

  function validate(v: Values): Errors {
    const e: Errors = {};
    if (!accounts.some((a) => a.id === v.fromAccountId)) e.fromAccountId = 'Choose the account to send from.';
    if (!props.payees.some((p) => p.id === v.payeeId)) e.payeeId = 'Choose who to pay.';
    const amount = amountError(
      v.amount,
      accounts.find((a) => a.id === v.fromAccountId)?.availableCents ?? null,
    );
    if (amount) e.amount = amount;
    if (v.note.trim().length > 140) e.note = 'Keep the note under 140 characters.';
    return e;
  }

  function set<K extends keyof Values>(key: K, value: string) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function onReview(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus(null);
    setError(null);
    const found = validate(values);
    setErrors(found);
    const first = (Object.keys(ids) as (keyof typeof ids)[]).find(
      (k) => k in found && found[k as keyof Values],
    );
    if (first) {
      document.getElementById(ids[first].id)?.focus();
      return;
    }
    setStep('review');
  }

  function backToForm(message: string | null, problem: string | null = null) {
    setStep('form');
    setStatus(message);
    setError(problem);
    setPending(null);
    setCode('');
    setCodeError(null);
  }

  function finish(done: Completed) {
    setResult(done);
    setAccounts((list) => list.map((a) => (a.id === done.account.id ? done.account : a)));
    setTransfers((list) => [done.transfer, ...list.filter((t) => t.id !== done.transfer.id)]);
    setPending(null);
    setStep('done');
    setStatus(
      `Transfer sent: ${formatMoney(done.transfer.amountCents)} to ${done.transfer.payeeName}. ` +
        `Reference ${done.transfer.reference}. ${done.account.name} balance: ${formatMoney(done.account.balanceCents)}.`,
    );
  }

  async function onSend() {
    if (!account || !payee) return;
    // A native confirm dialog: Playwright dismisses these unless the test handles page.on('dialog').
    const ok = window.confirm(`Send ${formatMoney(amountCents)} to ${payee.name} from ${account.name}?`);
    if (!ok) {
      backToForm('Transfer cancelled. No money was sent.');
      return;
    }
    setStep('sending');
    setError(null);
    try {
      const res = await api<Completed | CodeRequired>('/api/bank/transfers', {
        body: {
          fromAccountId: account.id,
          payeeId: payee.id,
          amountCents,
          note: values.note.trim() || undefined,
        },
      });
      if (res.status === 'completed') finish(res);
      else {
        setPending(res);
        setStep('code');
      }
    } catch (e) {
      if (e instanceof ApiError && e.body.fields) {
        const mapped: Errors = {};
        for (const [k, msg] of Object.entries(e.body.fields)) {
          const key = API_FIELDS[k];
          if (key) mapped[key] = msg;
        }
        setErrors(mapped);
        backToForm(null, e.body.message);
      } else backToForm(null, e instanceof ApiError ? e.body.message : 'Something went wrong. Try again.');
    }
  }

  async function onConfirmCode(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) return;
    if (!/^\d{6}$/.test(code.trim())) {
      setCodeError('Enter the 6-digit security code.');
      codeInput.current?.focus();
      return;
    }
    setConfirming(true);
    setCodeError(null);
    try {
      finish(
        await api<Completed>(`/api/bank/transfers/${pending.transferId}/confirm`, {
          body: { code: code.trim() },
        }),
      );
    } catch (e) {
      if (e instanceof ApiError && e.body.code === 'invalid_code') {
        setCodeError(e.body.message);
        codeInput.current?.select();
      } else {
        const message = e instanceof ApiError ? e.body.message : 'Something went wrong. Try again.';
        setTransfers((list) =>
          list.map((t) =>
            t.id === pending.transferId ? { ...t, status: 'failed', codeExpiresAt: null } : t,
          ),
        );
        backToForm(null, message);
      }
    } finally {
      setConfirming(false);
    }
  }

  function startOver() {
    setValues((v) => ({ ...v, payeeId: '', amount: '', note: '' }));
    setResult(null);
    setErrors({});
    backToForm(null);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="flex min-w-0 flex-col gap-4">
        <StatusMessage message={status} tone={step === 'done' ? 'success' : 'info'} />
        <ErrorMessage message={error} />

        {step === 'form' && (
          <form
            ref={formRef}
            onSubmit={onReview}
            noValidate
            aria-label="New transfer"
            className="app-card p-5"
          >
            <h2 className="mb-4 text-lg font-semibold">New transfer</h2>
            {/* Disabled until hydrated, so nothing typed or selected before then is reset by React. */}
            <fieldset disabled={!hydrated} className="grid min-w-0 gap-4 sm:grid-cols-2">
              <Field
                ids={ids.fromAccountId}
                label="From account"
                error={errors.fromAccountId}
                hint={fromHint}
              >
                <select
                  {...controlProps(ids.fromAccountId, errors.fromAccountId, fromHint)}
                  className="app-input"
                  value={values.fromAccountId}
                  onChange={(e) => set('fromAccountId', e.target.value)}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field ids={ids.payeeId} label="Payee" error={errors.payeeId}>
                <select
                  {...controlProps(ids.payeeId, errors.payeeId)}
                  className="app-input"
                  value={values.payeeId}
                  onChange={(e) => set('payeeId', e.target.value)}
                >
                  <option value="">Choose a payee</option>
                  {props.payees.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                ids={ids.amount}
                label="Amount"
                error={errors.amount}
                hint={`In dollars, e.g. 250.00. Over ${formatMoney(SECURITY_CODE_THRESHOLD_CENTS)} needs a security code.`}
              >
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-2 left-3 text-app-muted"
                  >
                    $
                  </span>
                  <input
                    {...controlProps(
                      ids.amount,
                      errors.amount,
                      `In dollars, e.g. 250.00. Over ${formatMoney(SECURITY_CODE_THRESHOLD_CENTS)} needs a security code.`,
                    )}
                    className="app-input pl-7! tabular-nums"
                    inputMode="decimal"
                    autoComplete="off"
                    value={values.amount}
                    onChange={(e) => set('amount', e.target.value)}
                  />
                </div>
              </Field>
              <Field ids={ids.note} label="Note (optional)" error={errors.note}>
                <input
                  {...controlProps(ids.note, errors.note)}
                  className="app-input"
                  maxLength={160}
                  value={values.note}
                  onChange={(e) => set('note', e.target.value)}
                />
              </Field>
            </fieldset>
            <div className="mt-5 flex justify-end">
              <button type="submit" className="app-btn" disabled={!hydrated}>
                Review transfer
              </button>
            </div>
          </form>
        )}

        {(step === 'review' || step === 'sending') && account && payee && (
          <section aria-labelledby="review-h" className="app-card p-5">
            <h2
              id="review-h"
              ref={reviewHeading}
              tabIndex={-1}
              className="mb-4 text-lg font-semibold outline-none"
            >
              Review your transfer
            </h2>
            <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-app-muted">From</dt>
              <dd>
                {account.name} ({maskAccount(account.accountNumber)})
              </dd>
              <dt className="text-app-muted">To</dt>
              <dd>
                {payee.name} · {payee.bankName} {maskAccount(payee.accountNumber)}
              </dd>
              <dt className="text-app-muted">Amount</dt>
              <dd className="font-semibold tabular-nums">{formatMoney(amountCents)}</dd>
              <dt className="text-app-muted">Note</dt>
              <dd className="break-words">{values.note.trim() || '—'}</dd>
              <dt className="text-app-muted">Balance after</dt>
              <dd className="tabular-nums">{formatMoney(account.availableCents - amountCents)}</dd>
            </dl>
            {amountCents > SECURITY_CODE_THRESHOLD_CENTS && (
              <p className="mt-4 rounded-lg bg-app-raised px-3 py-2 text-sm text-app-warning">
                Transfers over {formatMoney(SECURITY_CODE_THRESHOLD_CENTS)} need a security code. We’ll text
                one to your phone after you send.
              </p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                className="app-btn app-btn-secondary"
                onClick={() => setStep('form')}
                disabled={step === 'sending'}
              >
                Edit
              </button>
              <button
                type="button"
                className="app-btn"
                onClick={() => void onSend()}
                disabled={step === 'sending'}
              >
                {step === 'sending' ? 'Sending…' : 'Send'}
              </button>
            </div>
          </section>
        )}

        {step === 'code' && pending && (
          <form onSubmit={onConfirmCode} noValidate aria-label="Approve transfer" className="app-card p-5">
            <h2 className="mb-2 text-lg font-semibold">Approve with a security code</h2>
            <p className="mb-4 text-sm text-app-muted">
              We sent a 6-digit code to your phone ending {pending.sentTo.slice(-4)}. It expires in 5 minutes
              and you have 3 tries.
            </p>
            <div className="max-w-xs">
              <Field ids={ids.code} label="Security code" error={codeError}>
                <input
                  {...controlProps(ids.code, codeError)}
                  ref={codeInput}
                  className="app-input font-mono tracking-[0.3em]"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.replace(/\D/g, ''));
                    setCodeError(null);
                  }}
                />
              </Field>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                className="app-btn app-btn-secondary"
                onClick={() => backToForm('Transfer cancelled. No money was sent.')}
              >
                Cancel transfer
              </button>
              <button type="submit" className="app-btn" disabled={confirming}>
                {confirming ? 'Checking…' : 'Confirm transfer'}
              </button>
            </div>
          </form>
        )}

        {step === 'done' && result && (
          <section aria-labelledby="done-h" className="app-card p-5">
            <h2 id="done-h" className="mb-4 text-lg font-semibold text-app-success">
              Transfer sent
            </h2>
            <dl className="grid grid-cols-[8rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
              <dt className="text-app-muted">Reference</dt>
              <dd className="font-mono font-semibold">{result.transfer.reference}</dd>
              <dt className="text-app-muted">Amount</dt>
              <dd className="tabular-nums">{formatMoney(result.transfer.amountCents)}</dd>
              <dt className="text-app-muted">To</dt>
              <dd>{result.transfer.payeeName}</dd>
              <dt className="text-app-muted">New balance</dt>
              <dd className="tabular-nums">
                {formatMoney(result.account.balanceCents)} in {result.account.name}
              </dd>
            </dl>
            <div className="mt-5 flex justify-end">
              <button type="button" className="app-btn" onClick={startOver}>
                Make another transfer
              </button>
            </div>
          </section>
        )}
      </div>

      <aside aria-labelledby="balances-h" className="flex min-w-0 flex-col gap-6">
        <section className="app-card p-5">
          <h2 id="balances-h" className="mb-3 font-semibold">
            Available to send
          </h2>
          <ul className="flex flex-col gap-2 text-sm" aria-label="Account balances">
            {accounts.map((a) => (
              <li key={a.id} className="flex justify-between gap-3">
                <span>{a.name}</span>
                <span className="font-semibold tabular-nums">{formatMoney(a.availableCents)}</span>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="recent-transfers-h" className="app-card p-5">
          <h2 id="recent-transfers-h" className="mb-3 font-semibold">
            Recent transfers
          </h2>
          {transfers.length === 0 ? (
            <p className="text-sm text-app-muted">No transfers yet.</p>
          ) : (
            <ul className="divide-y divide-app-line text-sm" aria-label="Recent transfers">
              {transfers.slice(0, 6).map((t) => (
                <li key={t.id} className="flex flex-col gap-0.5 py-2.5">
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">{t.payeeName}</span>
                    <span className="tabular-nums">{formatMoney(t.amountCents)}</span>
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-3 text-xs text-app-muted">
                    <span>{formatDateTime(t.createdAt)}</span>
                    <span>
                      {STATUS_LABEL[t.status]}
                      {t.reference ? ` · ${t.reference}` : ''}
                    </span>
                  </div>
                  {t.note && <p className="text-xs break-words text-app-muted">{t.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>

      {step === 'code' && pending && <PhoneNotification transferId={pending.transferId} />}
    </div>
  );
}

interface NotificationJson {
  id: string;
  transferId: string | null;
  title: string;
  body: string;
}

/**
 * A simulated text message on the customer's phone. The server releases it about 2 seconds after the
 * transfer is created; until then the island polls.
 */
function PhoneNotification({ transferId }: { transferId: string }) {
  const [message, setMessage] = useState<NotificationJson | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const poll = async () => {
      try {
        const { items } = await api<{ items: NotificationJson[] }>('/api/bank/notifications');
        const found = items.find((n) => n.transferId === transferId);
        if (found && !stopped) {
          setMessage(found);
          return;
        }
      } catch {
        // Keep polling: the phone just hasn't got signal yet.
      }
      if (!stopped) timer = window.setTimeout(poll, 500);
    };
    timer = window.setTimeout(poll, 500);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [transferId]);

  if (!message || dismissed) return null;
  return (
    <aside
      aria-label="Phone notification"
      className="fixed right-4 bottom-4 left-4 z-10 rounded-2xl border border-app-line-strong bg-app-surface p-4 text-sm shadow-lg sm:left-auto sm:w-80"
    >
      <div className="mb-1 flex items-center justify-between gap-2 text-xs text-app-muted">
        <span>Messages · {message.title}</span>
        <span>now</span>
      </div>
      <p className="text-app-text">{message.body}</p>
      <div className="mt-2 flex justify-end">
        <button
          type="button"
          className="text-xs text-app-accent underline"
          onClick={() => setDismissed(true)}
        >
          Dismiss notification
        </button>
      </div>
    </aside>
  );
}
