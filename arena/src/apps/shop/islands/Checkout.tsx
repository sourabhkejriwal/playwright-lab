/**
 * Three-step checkout: Shipping → Delivery → Payment. The card fields are a separate page in an iframe
 * (hosted fields) that hands back a payment token over postMessage; the order is then placed with
 * POST /api/shop/orders.
 */
import { withHydration } from './hydration';
import { useEffect, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { api, ApiError } from '~/islands/api';
import type { Cart, Order } from '../types';
import { COUNTRIES, validateAddress, type CountryId } from '../address';
import {
  computeTotals,
  deliveryLabel,
  deliveryPriceCents,
  DELIVERY_OPTIONS,
  type DeliveryId,
} from '../pricing';
import { formatMoney, SHOP_PATH } from '../format';
import { CHECKOUT_SOURCE, FRAME_SOURCE, type CheckoutMessage, type FrameMessage } from '../payment-protocol';
import { OrderTotals } from './OrderTotals';
import { notifyCartCount } from './cart-events';

const STEPS = ['Shipping', 'Delivery', 'Payment'] as const;

interface Address {
  fullName: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: CountryId;
}

function Field({
  name,
  label,
  error,
  children,
}: {
  name: string;
  label: string;
  error?: string;
  children: (props: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => ReactNode;
}) {
  const id = `ship-${name}`;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? `${id}-error` : undefined,
      })}
      {error && (
        <p id={`${id}-error`} className="text-xs text-app-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Checkout({ cart }: { cart: Cart }) {
  const [step, setStep] = useState(0);
  const [address, setAddress] = useState<Address>({
    fullName: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'US',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [delivery, setDelivery] = useState<DeliveryId>('standard');
  const [frameReady, setFrameReady] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const firstRender = useRef(true);

  const couponCode = cart.coupon?.code ?? null;
  const totals = computeTotals(cart.items, couponCode, delivery);
  const net = totals.subtotalCents - totals.discountCents;
  const country = COUNTRIES.find((c) => c.id === address.country)!;

  // Move focus to the new step's heading, so keyboard and screen reader users land in the right place.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  // Messages from the hosted card fields.
  useEffect(() => {
    async function onMessage(e: MessageEvent<FrameMessage>) {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const msg = e.data;
      if (msg?.source !== FRAME_SOURCE) return;
      if (msg.type === 'ready') setFrameReady(true);
      else if (msg.type === 'invalid') setPlacing(false);
      else if (msg.type === 'token') await placeOrder(msg.token);
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  });

  const set = (key: keyof Address, value: string) => {
    setAddress((a) => ({ ...a, [key]: value }));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  };

  function submitShipping(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const found = validateAddress(address);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`ship-${first}`)?.focus();
      return;
    }
    setStep(1);
  }

  function startPayment() {
    setPayError(null);
    setPlacing(true);
    const msg: CheckoutMessage = { source: CHECKOUT_SOURCE, type: 'tokenize' };
    frameRef.current?.contentWindow?.postMessage(msg, window.location.origin);
  }

  async function placeOrder(paymentToken: string) {
    try {
      const shipping = {
        fullName: address.fullName,
        line1: address.line1,
        line2: address.line2 || undefined,
        city: address.city,
        state: address.country === 'US' ? address.state : undefined,
        postalCode: address.postalCode,
        country: address.country,
      };
      const order = await api<Order>('/api/shop/orders', { body: { shipping, delivery, paymentToken } });
      notifyCartCount(0);
      window.location.assign(`${SHOP_PATH}/checkout/confirmation?order=${order.id}`);
    } catch (err) {
      setPayError(err instanceof ApiError ? err.body.message : 'Something went wrong. Try again.');
      setPlacing(false);
    }
  }

  const heading = (text: string, id: string) => (
    <h2 id={id} ref={headingRef} tabIndex={-1} className="mb-4 text-xl font-bold outline-none">
      {text}
    </h2>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex min-w-0 flex-col gap-6">
        <nav aria-label="Checkout progress">
          <ol className="flex items-center gap-2 text-sm">
            {STEPS.map((label, i) => (
              <li
                key={label}
                aria-current={i === step ? 'step' : undefined}
                className={`flex flex-1 items-center gap-2 border-b-4 pb-2 ${
                  i <= step ? 'border-app-accent' : 'border-app-line'
                } ${i === step ? 'font-bold' : 'text-app-muted'}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs ${
                    i < step ? 'bg-app-accent text-app-on-accent' : 'border border-app-line-strong'
                  }`}
                >
                  {i < step ? '✓' : i + 1}
                </span>
                {label}
                {i < step && <span className="sr-only"> (completed)</span>}
              </li>
            ))}
          </ol>
        </nav>

        {step === 0 && (
          <form noValidate onSubmit={submitShipping} aria-labelledby="step-shipping" className="app-card p-5">
            {heading('Shipping address', 'step-shipping')}
            {Object.keys(errors).length > 0 && (
              <p
                role="alert"
                className="mb-4 rounded-lg border border-app-danger px-3 py-2 text-sm text-app-danger"
              >
                Check the highlighted fields.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field name="fullName" label="Full name" error={errors.fullName}>
                  {(p) => (
                    <input
                      {...p}
                      className="app-input"
                      autoComplete="name"
                      value={address.fullName}
                      onChange={(e) => set('fullName', e.target.value)}
                    />
                  )}
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field name="country" label="Country" error={errors.country}>
                  {(p) => (
                    <select
                      {...p}
                      className="app-input"
                      autoComplete="country"
                      value={address.country}
                      onChange={(e) => {
                        set('country', e.target.value);
                        setErrors(({ postalCode: _, state: __, ...rest }) => rest);
                      }}
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field name="line1" label="Street address" error={errors.line1}>
                  {(p) => (
                    <input
                      {...p}
                      className="app-input"
                      autoComplete="address-line1"
                      value={address.line1}
                      onChange={(e) => set('line1', e.target.value)}
                    />
                  )}
                </Field>
              </div>
              <div className="sm:col-span-2">
                <Field name="line2" label="Apartment, suite, etc. (optional)">
                  {(p) => (
                    <input
                      {...p}
                      className="app-input"
                      autoComplete="address-line2"
                      value={address.line2}
                      onChange={(e) => set('line2', e.target.value)}
                    />
                  )}
                </Field>
              </div>
              <Field name="city" label="Town or city" error={errors.city}>
                {(p) => (
                  <input
                    {...p}
                    className="app-input"
                    autoComplete="address-level2"
                    value={address.city}
                    onChange={(e) => set('city', e.target.value)}
                  />
                )}
              </Field>
              {address.country === 'US' && (
                <Field name="state" label="State" error={errors.state}>
                  {(p) => (
                    <input
                      {...p}
                      className="app-input"
                      autoComplete="address-level1"
                      value={address.state}
                      onChange={(e) => set('state', e.target.value)}
                    />
                  )}
                </Field>
              )}
              <Field name="postalCode" label={country.postalLabel} error={errors.postalCode}>
                {(p) => (
                  <input
                    {...p}
                    className="app-input"
                    autoComplete="postal-code"
                    value={address.postalCode}
                    onChange={(e) => set('postalCode', e.target.value)}
                  />
                )}
              </Field>
            </div>
            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <a href={`${SHOP_PATH}/cart`} className="self-center text-sm">
                Back to cart
              </a>
              <button type="submit" className="app-btn">
                Continue to delivery
              </button>
            </div>
          </form>
        )}

        {step === 1 && (
          <form
            noValidate
            aria-labelledby="step-delivery"
            className="app-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              setStep(2);
            }}
          >
            {heading('Delivery method', 'step-delivery')}
            <fieldset>
              <legend className="sr-only">Delivery method</legend>
              <div className="flex flex-col gap-2">
                {DELIVERY_OPTIONS.map((d) => {
                  const price = deliveryPriceCents(d.id, net, couponCode);
                  return (
                    <label
                      key={d.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${
                        delivery === d.id ? 'border-app-accent bg-app-raised' : 'border-app-line-strong'
                      }`}
                    >
                      <input
                        type="radio"
                        name="delivery"
                        value={d.id}
                        checked={delivery === d.id}
                        onChange={() => setDelivery(d.id)}
                        aria-labelledby={`delivery-${d.id}`}
                        aria-describedby={`delivery-${d.id}-desc`}
                        className="h-4 w-4 accent-app-accent"
                      />
                      <span className="flex flex-1 flex-wrap items-baseline justify-between gap-2">
                        <span>
                          <span id={`delivery-${d.id}`} className="font-semibold">
                            {d.label}
                          </span>
                          <span id={`delivery-${d.id}-desc`} className="block text-sm text-app-muted">
                            {d.days} · {price === 0 ? 'Free' : formatMoney(price)}
                          </span>
                        </span>
                        <span aria-hidden="true" className="font-semibold">
                          {price === 0 ? 'Free' : formatMoney(price)}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <button type="button" className="app-btn app-btn-secondary" onClick={() => setStep(0)}>
                Back to shipping
              </button>
              <button type="submit" className="app-btn">
                Continue to payment
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <section aria-labelledby="step-payment" className="app-card p-5">
            {heading('Payment', 'step-payment')}
            <dl className="mb-4 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-app-muted">Shipping to</dt>
                <dd>
                  {address.fullName}, {address.line1}, {address.city} {address.postalCode}
                </dd>
              </div>
              <div>
                <dt className="text-app-muted">Delivery</dt>
                <dd>{deliveryLabel(delivery)}</dd>
              </div>
            </dl>
            <iframe
              ref={frameRef}
              src={`${SHOP_PATH}/payment-frame`}
              title="Secure card payment"
              className="h-96 w-full rounded-lg border border-app-line"
            />
            <p className="mt-2 text-xs text-app-muted">
              Test cards: 4242 4242 4242 4242 is approved, 4000 0000 0000 0002 is declined. Any future expiry
              date and any 3-digit security code.
            </p>
            {payError && (
              <p
                role="alert"
                className="mt-4 rounded-lg border border-app-danger px-3 py-2 text-sm text-app-danger"
              >
                {payError}
              </p>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                className="app-btn app-btn-secondary"
                disabled={placing}
                onClick={() => {
                  setFrameReady(false);
                  setStep(1);
                }}
              >
                Back to delivery
              </button>
              <div className="flex items-center gap-3">
                {placing && <span className="text-sm text-app-muted">Processing payment…</span>}
                <button
                  type="button"
                  className="app-btn"
                  disabled={!frameReady || placing}
                  aria-busy={placing}
                  onClick={startPayment}
                >
                  Place order
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      <aside aria-labelledby="checkout-summary" className="app-card flex flex-col gap-3 self-start p-4">
        <h2 id="checkout-summary" className="text-lg font-semibold">
          Order summary
        </h2>
        <ul aria-label="Items in your order" className="flex flex-col gap-2 text-sm">
          {cart.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span>
                {i.quantity} × {i.name}
                {i.size && <span className="text-app-muted"> ({i.size})</span>}
              </span>
              <span>{formatMoney(i.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
        <OrderTotals totals={totals} couponCode={couponCode} />
      </aside>
    </div>
  );
}

export default withHydration(Checkout);
