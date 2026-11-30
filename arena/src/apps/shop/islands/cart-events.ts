/** Islands are separate React roots; the header's cart badge listens for this event to stay in sync. */
const EVENT = 'shop:cart-count';

export function notifyCartCount(count: number): void {
  window.dispatchEvent(new CustomEvent<number>(EVENT, { detail: count }));
}

export function onCartCount(listener: (count: number) => void): () => void {
  const handler = (e: Event) => listener((e as CustomEvent<number>).detail);
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
