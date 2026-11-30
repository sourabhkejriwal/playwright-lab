/**
 * Pricing rules, shared by the server (which is the source of truth for orders) and the islands (which show
 * the same maths live). All money is integer cents.
 *
 *   subtotal  = Σ unit price × quantity
 *   discount  = 10% of the subtotal with SAVE10 (rounded to the cent)
 *   shipping  = the delivery option's price; Standard is free when subtotal − discount ≥ $100 or with FREESHIP
 *   tax       = 8% of (subtotal − discount), rounded; shipping is not taxed
 *   total     = subtotal − discount + shipping + tax
 */
import type { AppliedCoupon, Totals } from './types';

export const TAX_RATE = 0.08;
export const FREE_SHIPPING_THRESHOLD_CENTS = 10_000;
export const MAX_LINE_QUANTITY = 10;

export const DELIVERY_OPTIONS = [
  { id: 'standard', label: 'Standard', days: '5–7 business days', priceCents: 795 },
  { id: 'express', label: 'Express', days: '2–3 business days', priceCents: 1495 },
  { id: 'next_day', label: 'Next day', days: 'Next business day', priceCents: 2495 },
] as const;
export type DeliveryId = (typeof DELIVERY_OPTIONS)[number]['id'];
export const DELIVERY_IDS = DELIVERY_OPTIONS.map((d) => d.id) as [DeliveryId, ...DeliveryId[]];
export const deliveryLabel = (id: string): string => DELIVERY_OPTIONS.find((d) => d.id === id)?.label ?? id;

interface CouponRule {
  description: string;
  percentOff?: number;
  freeShipping?: boolean;
  expired?: boolean;
}

const COUPONS: Record<string, CouponRule> = {
  SAVE10: { description: '10% off your order', percentOff: 10 },
  FREESHIP: { description: 'Free standard shipping', freeShipping: true },
  EXPIRED20: { description: '20% off your order', percentOff: 20, expired: true },
};

export type CouponCheck =
  | { ok: true; coupon: AppliedCoupon }
  | { ok: false; code: 'coupon_expired' | 'coupon_invalid'; message: string };

/** Codes are case-insensitive and trimmed. */
export function checkCoupon(input: string): CouponCheck {
  const code = input.trim().toUpperCase();
  const rule = COUPONS[code];
  if (!rule) return { ok: false, code: 'coupon_invalid', message: 'Invalid code' };
  if (rule.expired) return { ok: false, code: 'coupon_expired', message: 'This code has expired' };
  return { ok: true, coupon: { code, description: rule.description } };
}

/** Standard delivery's price for this basket (free over the threshold or with FREESHIP). */
export function standardShippingCents(netCents: number, couponCode: string | null): number {
  if (netCents <= 0) return 0;
  if (couponCode && COUPONS[couponCode]?.freeShipping) return 0;
  return netCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : DELIVERY_OPTIONS[0].priceCents;
}

export function deliveryPriceCents(
  delivery: DeliveryId,
  netCents: number,
  couponCode: string | null,
): number {
  if (delivery === 'standard') return standardShippingCents(netCents, couponCode);
  return DELIVERY_OPTIONS.find((d) => d.id === delivery)!.priceCents;
}

export function computeTotals(
  lines: { unitPriceCents: number; quantity: number }[],
  couponCode: string | null,
  delivery: DeliveryId = 'standard',
): Totals {
  const subtotalCents = lines.reduce((sum, l) => sum + l.unitPriceCents * l.quantity, 0);
  const percent = (couponCode && COUPONS[couponCode]?.percentOff) || 0;
  const discountCents = Math.round((subtotalCents * percent) / 100);
  const net = subtotalCents - discountCents;
  const shippingCents = subtotalCents > 0 ? deliveryPriceCents(delivery, net, couponCode) : 0;
  const taxCents = Math.round(net * TAX_RATE);
  return {
    subtotalCents,
    discountCents,
    shippingCents,
    taxCents,
    totalCents: net + shippingCents + taxCents,
  };
}
