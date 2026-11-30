import { useEffect, useState } from 'react';
import { onCartCount } from './cart-events';
import { plural, SHOP_PATH } from '../format';

/** The header's cart link and badge. Its accessible name says how many items are in the cart: "Cart, 2 items". */
export default function CartLink({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState(initialCount);
  useEffect(() => onCartCount(setCount), []);
  return (
    <a
      href={`${SHOP_PATH}/cart`}
      aria-label={`Cart, ${plural(count, 'item')}`}
      className="inline-flex items-center gap-2 rounded-lg border border-app-line-strong bg-app-surface px-3 py-1.5 text-sm font-semibold text-app-text! no-underline hover:border-app-accent"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-4 w-4"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M3 4h2l2.4 10.2a1 1 0 0 0 1 .8h8.9a1 1 0 0 0 1-.8L20 7H6" />
        <circle cx="9" cy="19" r="1.5" />
        <circle cx="17" cy="19" r="1.5" />
      </svg>
      Cart
      <span
        data-testid="cart-count"
        className="min-w-6 rounded-full bg-app-accent px-1.5 text-center text-xs leading-5 text-app-on-accent"
      >
        {count}
      </span>
    </a>
  );
}
