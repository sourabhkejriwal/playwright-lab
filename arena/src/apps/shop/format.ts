const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** 18900 → "$189.00". */
export const formatMoney = (cents: number): string => money.format(cents / 100);

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
/** ISO string → "Nov 30, 2026" (UTC, so the server and the browser agree). */
export const formatDate = (iso: string): string => date.format(new Date(iso));

export const SHOP_PATH = '/apps/shop';
export const productPath = (id: string): string => `${SHOP_PATH}/products/${id}`;

export const SHOP_NAV = [
  { href: SHOP_PATH, label: 'Shop' },
  { href: `${SHOP_PATH}/wishlist`, label: 'Wishlist' },
  { href: `${SHOP_PATH}/orders`, label: 'Orders' },
];

export const STATUS_LABEL: Record<string, string> = {
  processing: 'Processing',
  shipped: 'Shipped',
  delivered: 'Delivered',
};

/** "1 item" / "3 items". */
export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
