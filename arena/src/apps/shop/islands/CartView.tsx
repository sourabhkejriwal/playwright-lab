/**
 * The cart: change quantities, remove a line (with an "Undo" toast that lasts 5 seconds), apply a coupon,
 * and see the totals the server works out.
 */
import { withHydration } from './hydration';
import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api, ApiError } from '~/islands/api';
import type { Cart, CartItem } from '../types';
import { formatMoney, productPath, SHOP_PATH } from '../format';
import { MAX_LINE_QUANTITY } from '../pricing';
import { ProductArt } from './ProductArt';
import { QuantityStepper } from './QuantityStepper';
import { OrderTotals } from './OrderTotals';
import { notifyCartCount } from './cart-events';

export const UNDO_MS = 5000;

interface Removed {
  item: CartItem;
}

function CartView({ initial }: { initial: Cart }) {
  const [cart, setCart] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [lineError, setLineError] = useState<{ id: string; message: string } | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const [code, setCode] = useState('');
  const [couponMessage, setCouponMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function apply(next: Cart) {
    setCart(next);
    notifyCartCount(next.count);
  }

  async function mutate(fn: () => Promise<Cart>, itemId?: string): Promise<boolean> {
    setBusy(true);
    setLineError(null);
    try {
      apply(await fn());
      return true;
    } catch (e) {
      const message = e instanceof ApiError ? e.body.message : 'Something went wrong. Try again.';
      setLineError({ id: itemId ?? '', message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  const setQuantity = (item: CartItem, quantity: number) =>
    mutate(() => api<Cart>(`/api/shop/cart/${item.id}`, { method: 'PATCH', body: { quantity } }), item.id);

  async function remove(item: CartItem) {
    if (await mutate(() => api<Cart>(`/api/shop/cart/${item.id}`, { method: 'DELETE' }), item.id)) {
      clearTimeout(timer.current);
      setRemoved({ item });
      timer.current = setTimeout(() => setRemoved(null), UNDO_MS);
    }
  }

  async function undo() {
    if (!removed) return;
    clearTimeout(timer.current);
    const { item } = removed;
    setRemoved(null);
    await mutate(() => api<Cart>(`/api/shop/cart/${item.id}/restore`, { method: 'POST' }), item.id);
  }

  async function applyCoupon(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setCouponMessage(null);
    if (!code.trim()) {
      setCouponMessage({ ok: false, text: 'Enter a code' });
      return;
    }
    setBusy(true);
    try {
      const next = await api<Cart>('/api/shop/cart/coupon', { body: { code } });
      apply(next);
      setCode('');
      setCouponMessage({ ok: true, text: `${next.coupon!.code} applied: ${next.coupon!.description}` });
    } catch (err) {
      setCouponMessage({
        ok: false,
        text: err instanceof ApiError ? err.body.message : 'Could not apply the code',
      });
    } finally {
      setBusy(false);
    }
  }

  async function removeCoupon() {
    setCouponMessage(null);
    await mutate(() => api<Cart>('/api/shop/cart/coupon', { method: 'DELETE' }));
  }

  const toast = (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4">
      {removed && (
        <div className="pointer-events-auto flex items-center gap-4 rounded-lg bg-app-text px-4 py-3 text-sm text-app-surface">
          <span>Removed {removed.item.name} from your cart.</span>
          <button type="button" className="font-bold underline" onClick={() => void undo()}>
            Undo
          </button>
        </div>
      )}
    </div>
  );

  if (cart.items.length === 0) {
    return (
      <>
        <div className="app-card flex flex-col items-start gap-3 p-6">
          <h2 className="text-lg font-semibold">Your cart is empty</h2>
          <p className="text-sm text-app-muted">Find something for your next trip.</p>
          <a href={SHOP_PATH} className="app-btn no-underline text-app-on-accent!">
            Continue shopping
          </a>
        </div>
        {toast}
      </>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <ul aria-label="Cart items" className="flex flex-col gap-3">
        {cart.items.map((item) => (
          <li key={item.id}>
            <article aria-labelledby={`line-${item.id}`} className="app-card flex gap-4 p-4">
              <a href={productPath(item.productId)} tabIndex={-1} aria-hidden="true" className="shrink-0">
                <ProductArt
                  art={item.art}
                  color={item.colorHex ?? 'var(--app-accent)'}
                  className="h-20 w-24 rounded-lg sm:h-24 sm:w-32"
                />
              </a>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 id={`line-${item.id}`} className="font-semibold">
                      <a
                        href={productPath(item.productId)}
                        className="text-app-text! no-underline hover:underline"
                      >
                        {item.name}
                      </a>
                    </h2>
                    <p className="text-sm text-app-muted">
                      {[item.size && `Size: ${item.size}`, item.color && `Colour: ${item.color}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="text-sm text-app-muted">{formatMoney(item.unitPriceCents)} each</p>
                  </div>
                  <p data-testid="line-total" className="font-bold">
                    {formatMoney(item.lineTotalCents)}
                  </p>
                </div>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <QuantityStepper
                    value={item.quantity}
                    max={Math.min(item.stock, MAX_LINE_QUANTITY)}
                    label={`Quantity for ${item.name}`}
                    of={item.name}
                    disabled={busy}
                    onChange={(q) => void setQuantity(item, q)}
                  />
                  <button
                    type="button"
                    className="text-sm text-app-danger underline"
                    aria-label={`Remove ${item.name}`}
                    disabled={busy}
                    onClick={() => void remove(item)}
                  >
                    Remove
                  </button>
                </div>
                {lineError?.id === item.id && (
                  <p role="alert" className="text-sm text-app-danger">
                    {lineError.message}
                  </p>
                )}
              </div>
            </article>
          </li>
        ))}
      </ul>

      <aside aria-labelledby="summary-heading" className="app-card flex flex-col gap-4 self-start p-4">
        <h2 id="summary-heading" className="text-lg font-semibold">
          Order summary
        </h2>
        <form onSubmit={applyCoupon} noValidate className="flex flex-col gap-1.5" aria-label="Coupon">
          <label htmlFor="coupon" className="text-sm font-semibold">
            Coupon code
          </label>
          <div className="flex gap-2">
            <input
              id="coupon"
              className="app-input"
              value={code}
              autoComplete="off"
              aria-invalid={couponMessage && !couponMessage.ok ? true : undefined}
              aria-describedby={couponMessage ? 'coupon-message' : undefined}
              onChange={(e) => setCode(e.target.value)}
            />
            <button type="submit" className="app-btn app-btn-secondary" disabled={busy}>
              Apply
            </button>
          </div>
          {couponMessage && (
            <p
              id="coupon-message"
              role={couponMessage.ok ? 'status' : 'alert'}
              className={`text-sm ${couponMessage.ok ? 'text-app-success' : 'text-app-danger'}`}
            >
              {couponMessage.text}
            </p>
          )}
        </form>
        {cart.coupon && (
          <p className="flex items-center justify-between gap-2 rounded-lg bg-app-raised px-3 py-2 text-sm">
            <span>
              <strong>{cart.coupon.code}</strong> · {cart.coupon.description}
            </span>
            <button type="button" className="text-app-accent underline" onClick={() => void removeCoupon()}>
              Remove coupon
            </button>
          </p>
        )}
        {lineError?.id === '' && (
          <p role="alert" className="text-sm text-app-danger">
            {lineError.message}
          </p>
        )}
        <OrderTotals totals={cart.totals} couponCode={cart.coupon?.code} />
        <p className="text-xs text-app-muted">Free standard shipping on orders over $100.</p>
        <a href={`${SHOP_PATH}/checkout`} className="app-btn no-underline text-app-on-accent!">
          Checkout
        </a>
        <a href={SHOP_PATH} className="text-center text-sm">
          Continue shopping
        </a>
      </aside>
      {toast}
    </div>
  );
}

export default withHydration(CartView);
