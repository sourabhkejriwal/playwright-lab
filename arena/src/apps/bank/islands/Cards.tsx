import { useState } from 'react';
import { api, ApiError } from '~/islands/api';
import {
  CARD_LIMIT_MAX_CENTS,
  CARD_LIMIT_MIN_CENTS,
  CARD_LIMIT_STEP_CENTS,
  formatMoney,
  maskAccount,
  type CardJson,
} from '../shared';
import { ErrorMessage, StatusMessage, useHydrated } from './ui';

interface Props {
  card: CardJson;
  holder: string;
  accountName: string;
  accountNumber: string;
}

const whole = (cents: number) => formatMoney(cents).replace(/\.00$/, '');

export default function Cards({ card: initial, holder, accountName, accountNumber }: Props) {
  const hydrated = useHydrated();
  const [card, setCard] = useState(initial);
  const [limitDollars, setLimitDollars] = useState(initial.spendingLimitCents / 100);
  const [saving, setSaving] = useState<'frozen' | 'limit' | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function patch(
    body: Partial<Pick<CardJson, 'frozen' | 'spendingLimitCents'>>,
    what: 'frozen' | 'limit',
  ) {
    setSaving(what);
    setError(null);
    setStatus(null);
    try {
      const updated = await api<CardJson>(`/api/bank/cards/${card.id}`, { method: 'PATCH', body });
      setCard(updated);
      return updated;
    } catch (e) {
      setError(e instanceof ApiError ? e.body.message : 'Could not update the card. Try again.');
      return null;
    } finally {
      setSaving(null);
    }
  }

  async function toggleFrozen() {
    const updated = await patch({ frozen: !card.frozen }, 'frozen');
    if (updated) {
      setStatus(
        updated.frozen
          ? 'Your card is frozen. New purchases and withdrawals will be declined.'
          : 'Your card is active again.',
      );
    }
  }

  async function saveLimit() {
    const updated = await patch({ spendingLimitCents: Math.round(limitDollars * 100) }, 'limit');
    if (updated) setStatus(`Spending limit saved: ${whole(updated.spendingLimitCents)} per month.`);
  }

  const limitChanged = Math.round(limitDollars * 100) !== card.spendingLimitCents;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <div
        className={`relative flex aspect-[1.586] w-full max-w-sm flex-col justify-between rounded-2xl bg-app-accent p-5 text-app-on-accent ${
          card.frozen ? 'opacity-60 grayscale' : ''
        }`}
        aria-label={`${card.name} card ending ${card.last4}${card.frozen ? ', frozen' : ''}`}
        role="img"
      >
        <div className="flex items-start justify-between">
          <span className="font-semibold">Tidepool</span>
          <span className="text-xs tracking-wide uppercase">{card.frozen ? 'Frozen' : 'Debit'}</span>
        </div>
        <p className="font-mono text-lg tracking-widest">•••• •••• •••• {card.last4}</p>
        <div className="flex items-end justify-between text-xs">
          <div>
            <p className="opacity-80">Card holder</p>
            <p className="text-sm font-medium">{holder}</p>
          </div>
          <div className="text-right">
            <p className="opacity-80">Expires</p>
            <p className="text-sm font-medium">{card.expires}</p>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <StatusMessage message={status} />
        <ErrorMessage message={error} />
        <section aria-labelledby="card-h" className="app-card p-5">
          <h2 id="card-h" className="font-semibold">
            {card.name} ending {card.last4}
          </h2>
          <p className="text-sm text-app-muted">
            Linked to {accountName} ({maskAccount(accountNumber)})
          </p>

          <div className="mt-5 flex items-center justify-between gap-4 border-t border-app-line pt-5">
            <div>
              <p id="freeze-label" className="font-medium">
                Freeze card
              </p>
              <p id="freeze-desc" className="text-sm text-app-muted">
                Lost it, or just being careful? Freezing blocks new purchases until you unfreeze it.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={card.frozen}
              aria-labelledby="freeze-label"
              aria-describedby="freeze-desc"
              disabled={!hydrated || saving !== null}
              onClick={() => void toggleFrozen()}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors ${
                card.frozen ? 'border-app-accent bg-app-accent' : 'border-app-line-strong bg-app-raised'
              }`}
            >
              <span
                aria-hidden="true"
                className={`inline-block h-5 w-5 rounded-full bg-app-surface shadow transition-transform ${
                  card.frozen ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="mt-5 flex flex-col gap-2 border-t border-app-line pt-5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor="limit" className="font-medium">
                Monthly spending limit
              </label>
              {/* Not an <output>: that has an implicit status role, and the page already has one. */}
              <span aria-hidden="true" className="text-lg font-semibold tabular-nums">
                {whole(limitDollars * 100)}
              </span>
            </div>
            <input
              id="limit"
              type="range"
              min={CARD_LIMIT_MIN_CENTS / 100}
              max={CARD_LIMIT_MAX_CENTS / 100}
              step={CARD_LIMIT_STEP_CENTS / 100}
              value={limitDollars}
              aria-valuetext={whole(limitDollars * 100)}
              disabled={!hydrated}
              onChange={(e) => setLimitDollars(Number(e.target.value))}
              className="w-full accent-app-accent"
            />
            <div className="flex justify-between text-xs text-app-muted">
              <span>{whole(CARD_LIMIT_MIN_CENTS)}</span>
              <span>{whole(CARD_LIMIT_MAX_CENTS)}</span>
            </div>
            <p className="text-sm text-app-muted">Saved limit: {whole(card.spendingLimitCents)} per month.</p>
            <div>
              <button
                type="button"
                className="app-btn"
                disabled={!hydrated || !limitChanged || saving !== null}
                onClick={() => void saveLimit()}
              >
                {saving === 'limit' ? 'Saving…' : 'Save limit'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
