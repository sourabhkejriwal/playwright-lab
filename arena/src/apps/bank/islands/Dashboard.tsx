import { useState } from 'react';
import {
  formatDate,
  formatMoney,
  formatSigned,
  maskAccount,
  type AccountJson,
  type TransactionJson,
} from '../shared';
import SessionTimeout from './SessionTimeout';
import { useHydrated } from './ui';

interface Props {
  accounts: AccountJson[];
  recent: TransactionJson[];
  /** Seconds of inactivity before the session warning (default 120, `?idle=` on the page). */
  idleSeconds: number;
}

const MASK = '••••••';

export default function Dashboard({ accounts, recent, idleSeconds }: Props) {
  const hydrated = useHydrated();
  const [shown, setShown] = useState(false);
  const total = accounts.reduce((sum, a) => sum + a.balanceCents, 0);
  const money = (cents: number) => (shown ? formatMoney(cents) : MASK);

  return (
    <div className="flex flex-col gap-8">
      {/* Part of this island, so once "Show balances" is enabled the inactivity timer is running too. */}
      <SessionTimeout idleSeconds={idleSeconds} countdownSeconds={60} returnTo="/apps/bank" />
      <section aria-labelledby="accounts-h" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="accounts-h" className="text-lg font-semibold">
              Your accounts
            </h2>
            <p className="text-sm text-app-muted">
              Total balance{' '}
              <span className="font-semibold text-app-text" data-masked={!shown}>
                {money(total)}
              </span>
            </p>
          </div>
          {/* A toggle button keeps its name; its state is aria-pressed. */}
          <button
            type="button"
            className="app-btn app-btn-secondary"
            aria-pressed={shown}
            disabled={!hydrated}
            onClick={() => setShown((s) => !s)}
          >
            <span aria-hidden="true">{shown ? '◉' : '◎'}</span>
            Show balances
          </button>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2" aria-label="Accounts">
          {accounts.map((a) => (
            <li key={a.id} className="app-card flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{a.name}</h3>
                  <p className="text-sm text-app-muted">
                    <span className="sr-only">Account ending </span>
                    {maskAccount(a.accountNumber)}
                  </p>
                </div>
                <span className="rounded-full bg-app-raised px-2 py-0.5 text-xs text-app-muted capitalize">
                  {a.kind}
                </span>
              </div>
              <div>
                <p className="text-xs text-app-muted" id={`bal-${a.id}`}>
                  Available balance
                </p>
                <p className="text-2xl font-semibold tabular-nums" aria-labelledby={`bal-${a.id}`}>
                  {money(a.availableCents)}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <a href="/apps/bank/transfers" className="app-btn no-underline text-app-on-accent!">
            Make a transfer
          </a>
          <a href="/apps/bank/statements" className="app-btn app-btn-secondary no-underline text-app-text!">
            View statements
          </a>
        </div>
      </section>

      <section aria-labelledby="recent-h" className="app-card p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="recent-h" className="text-lg font-semibold">
            Recent transactions
          </h2>
          <a href="/apps/bank/transactions" className="text-sm">
            View all transactions
          </a>
        </div>
        <ul aria-label="Recent transactions" className="divide-y divide-app-line">
          {recent.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-4 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-medium">{t.description}</p>
                <p className="text-xs text-app-muted">
                  {formatDate(t.postedAt)} · {t.accountName}
                </p>
              </div>
              <p className={`shrink-0 tabular-nums ${t.type === 'credit' ? 'text-app-success' : ''}`}>
                {formatSigned(t.amountCents)}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
