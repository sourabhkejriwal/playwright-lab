import { withHydration } from './hydration';
import { useState } from 'react';
import type { ProductSummary } from '../types';
import { SHOP_PATH } from '../format';
import { ProductCard } from './ProductCard';

/** Saved products. Un-saving one (the heart) takes it off the list. */
function WishlistView({ initial }: { initial: ProductSummary[] }) {
  const [items, setItems] = useState(initial);
  if (!items.length) {
    return (
      <div className="app-card flex flex-col items-start gap-3 p-6">
        <h2 className="text-lg font-semibold">Your wishlist is empty</h2>
        <p className="text-sm text-app-muted">Tap the heart on any product to save it for later.</p>
        <a href={SHOP_PATH} className="app-btn text-app-on-accent! no-underline">
          Browse gear
        </a>
      </div>
    );
  }
  return (
    <ul aria-label="Saved products" className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
      {items.map((p) => (
        <li key={p.id}>
          <ProductCard
            product={p}
            onWishlistChange={(saved) => !saved && setItems((list) => list.filter((x) => x.id !== p.id))}
          />
        </li>
      ))}
    </ul>
  );
}

export default withHydration(WishlistView);
