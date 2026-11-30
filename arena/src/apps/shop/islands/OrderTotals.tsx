import type { Totals } from '../types';
import { formatMoney } from '../format';
import { TAX_RATE } from '../pricing';

/** Subtotal / discount / shipping / tax / total. Each amount has a test id (subtotal, discount, shipping, tax, total). */
export function OrderTotals({ totals, couponCode }: { totals: Totals; couponCode?: string | null }) {
  const row = 'flex justify-between gap-4 py-1';
  return (
    <dl aria-label="Order totals" className="text-sm">
      <div className={row}>
        <dt>Subtotal</dt>
        <dd data-testid="subtotal">{formatMoney(totals.subtotalCents)}</dd>
      </div>
      {totals.discountCents > 0 && (
        <div className={`${row} text-app-success`}>
          <dt>Discount{couponCode ? ` (${couponCode})` : ''}</dt>
          <dd data-testid="discount">−{formatMoney(totals.discountCents)}</dd>
        </div>
      )}
      <div className={row}>
        <dt>Shipping</dt>
        <dd data-testid="shipping">
          {totals.shippingCents === 0 ? 'Free' : formatMoney(totals.shippingCents)}
        </dd>
      </div>
      <div className={row}>
        <dt>Tax ({Math.round(TAX_RATE * 100)}%)</dt>
        <dd data-testid="tax">{formatMoney(totals.taxCents)}</dd>
      </div>
      <div className={`${row} mt-1 border-t border-app-line pt-2 text-base font-bold`}>
        <dt>Total</dt>
        <dd data-testid="total">{formatMoney(totals.totalCents)}</dd>
      </div>
    </dl>
  );
}
