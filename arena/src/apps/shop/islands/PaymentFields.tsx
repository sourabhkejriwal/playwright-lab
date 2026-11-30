/**
 * Hosted card fields, rendered inside an iframe on the checkout page. The card number never leaves this
 * frame: when the parent asks, the frame validates the fields and answers with a payment token.
 */
import { withHydration } from './hydration';
import { useEffect, useRef, useState } from 'react';
import {
  CHECKOUT_SOURCE,
  FRAME_SOURCE,
  luhnValid,
  TEST_CARDS,
  type CheckoutMessage,
  type FrameMessage,
} from '../payment-protocol';

/** Deterministic pause while the card is "verified", so the processing state is visible. */
const VERIFY_MS = 800;

const formatNumber = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(\d{4})(?=\d)/g, '$1 ');

function formatExpiry(v: string) {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
}

type Fields = { number: string; expiry: string; cvc: string; name: string };

function validate(f: Fields): Record<string, string> {
  const errors: Record<string, string> = {};
  const digits = f.number.replace(/\s/g, '');
  if (digits.length < 16) errors.number = 'Your card number is incomplete';
  else if (!luhnValid(digits)) errors.number = 'Your card number is invalid';
  else if (!TEST_CARDS[digits]) errors.number = 'Use a test card, such as 4242 4242 4242 4242';
  const m = f.expiry.match(/^(\d{2}) \/ (\d{2})$/);
  if (!m) errors.expiry = "Your card's expiry date is incomplete";
  else {
    const month = Number(m[1]);
    const year = 2000 + Number(m[2]);
    const now = new Date();
    if (month < 1 || month > 12) errors.expiry = "Your card's expiry date is invalid";
    else if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
      errors.expiry = "Your card's expiry date is in the past";
    }
  }
  if (!/^\d{3,4}$/.test(f.cvc)) errors.cvc = "Your card's security code is incomplete";
  if (!f.name.trim()) errors.name = 'Enter the name on the card';
  return errors;
}

const post = (msg: FrameMessage) => window.parent.postMessage(msg, window.location.origin);

function PaymentFields() {
  const [fields, setFields] = useState<Fields>({ number: '', expiry: '', cvc: '', name: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [verifying, setVerifying] = useState(false);
  // The message listener is registered once, so it reads the fields through a ref.
  const latest = useRef(fields);
  latest.current = fields;

  useEffect(() => {
    function onMessage(e: MessageEvent<CheckoutMessage>) {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      if (e.data?.source !== CHECKOUT_SOURCE || e.data.type !== 'tokenize') return;
      const current = latest.current;
      const found = validate(current);
      setErrors(found);
      if (Object.keys(found).length) {
        post({ source: FRAME_SOURCE, type: 'invalid' });
        return;
      }
      const digits = current.number.replace(/\s/g, '');
      setVerifying(true);
      setTimeout(() => {
        setVerifying(false);
        post({
          source: FRAME_SOURCE,
          type: 'token',
          token: TEST_CARDS[digits]!,
          brand: 'Visa',
          last4: digits.slice(-4),
        });
      }, VERIFY_MS);
    }
    window.addEventListener('message', onMessage);
    post({ source: FRAME_SOURCE, type: 'ready' });
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const set = (key: keyof Fields, value: string) => {
    setFields((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  };

  const input = (key: keyof Fields, label: string, props: Record<string, string>) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`card-${key}`} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={`card-${key}`}
        className="app-input"
        value={fields[key]}
        aria-invalid={errors[key] ? true : undefined}
        aria-describedby={errors[key] ? `card-${key}-error` : undefined}
        disabled={verifying}
        onChange={(e) =>
          set(
            key,
            key === 'number'
              ? formatNumber(e.target.value)
              : key === 'expiry'
                ? formatExpiry(e.target.value)
                : key === 'cvc'
                  ? e.target.value.replace(/\D/g, '').slice(0, 4)
                  : e.target.value,
          )
        }
        {...props}
      />
      {errors[key] && (
        <p id={`card-${key}-error`} role="alert" className="text-xs text-app-danger">
          {errors[key]}
        </p>
      )}
    </div>
  );

  return (
    <form
      aria-label="Card details"
      noValidate
      onSubmit={(e) => e.preventDefault()}
      className="flex flex-col gap-3"
    >
      <p className="flex items-center gap-1.5 text-xs text-app-muted">
        <svg
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        Secured by Northpeak Pay
      </p>
      {input('number', 'Card number', {
        inputMode: 'numeric',
        autoComplete: 'cc-number',
        placeholder: '1234 1234 1234 1234',
      })}
      <div className="grid grid-cols-2 gap-3">
        {input('expiry', 'Expiry date', {
          inputMode: 'numeric',
          autoComplete: 'cc-exp',
          placeholder: 'MM / YY',
        })}
        {input('cvc', 'Security code', { inputMode: 'numeric', autoComplete: 'cc-csc', placeholder: 'CVC' })}
      </div>
      {input('name', 'Name on card', { autoComplete: 'cc-name' })}
      <p role="status" className="min-h-5 text-sm text-app-muted">
        {verifying ? 'Verifying card…' : ''}
      </p>
    </form>
  );
}

export default withHydration(PaymentFields);
