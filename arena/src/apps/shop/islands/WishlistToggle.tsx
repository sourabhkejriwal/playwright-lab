import { useState } from 'react';
import { api } from '~/islands/api';

interface Props {
  productId: string;
  name: string;
  initial: boolean;
  /** Called after the server agrees. */
  onChange?: (saved: boolean) => void;
  /** Button text; without it the button is an icon with an accessible name. */
  text?: string;
}

/** A toggle button (aria-pressed) that saves a product to the wishlist or removes it. */
export function WishlistToggle({ productId, name, initial, onChange, text }: Props) {
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const next = !saved;
    setBusy(true);
    setSaved(next); // optimistic; rolled back below if the request fails
    try {
      if (next) await api('/api/shop/wishlist', { body: { productId } });
      else await api(`/api/shop/wishlist/${productId}`, { method: 'DELETE' });
      onChange?.(next);
    } catch {
      setSaved(!next);
    } finally {
      setBusy(false);
    }
  }

  const heart = (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      aria-hidden="true"
      fill={saved ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
    </svg>
  );
  return text ? (
    <button
      type="button"
      aria-pressed={saved}
      disabled={busy}
      onClick={toggle}
      className="app-btn app-btn-secondary"
    >
      <span className={saved ? 'text-app-accent' : ''}>{heart}</span>
      {text}
    </button>
  ) : (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={`Save ${name} to wishlist`}
      disabled={busy}
      onClick={toggle}
      className={`rounded-full border border-app-line bg-app-surface p-1.5 ${saved ? 'text-app-accent' : 'text-app-muted'}`}
    >
      {heart}
    </button>
  );
}
