import type { ReactNode } from 'react';
import type { ProductSummary } from '../types';
import { categoryLabel } from '../types';
import { formatMoney, productPath } from '../format';
import { ProductArt } from './ProductArt';
import { Stars } from './Stars';
import { WishlistToggle } from './WishlistToggle';

const LOW_STOCK = 5;

/** One product in a grid: an <article> named by its heading, so tests can scope to it by name. */
export function ProductCard({
  product: p,
  onWishlistChange,
  actions,
}: {
  product: ProductSummary;
  onWishlistChange?: (saved: boolean) => void;
  actions?: ReactNode;
}) {
  const headingId = `product-${p.id}`;
  return (
    <article aria-labelledby={headingId} className="app-card flex h-full flex-col overflow-hidden">
      <div className="relative">
        <a href={productPath(p.id)} tabIndex={-1} aria-hidden="true">
          <ProductArt
            art={p.art}
            color={p.colors[0]?.hex ?? 'var(--app-accent)'}
            className="aspect-4/3 w-full"
          />
        </a>
        <div className="absolute top-2 right-2">
          <WishlistToggle productId={p.id} name={p.name} initial={p.wishlisted} onChange={onWishlistChange} />
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-xs tracking-wide text-app-muted uppercase">{categoryLabel(p.category)}</p>
        <h3 id={headingId} className="font-semibold leading-snug">
          <a href={productPath(p.id)} className="text-app-text! no-underline hover:underline">
            {p.name}
          </a>
        </h3>
        <p className="flex items-center gap-1.5 text-sm text-app-muted">
          <Stars rating={p.rating} />
          <span>({p.reviewCount})</span>
        </p>
        <div className="mt-auto flex flex-wrap items-baseline justify-between gap-2 pt-2">
          <p data-testid="price" className="text-lg font-bold">
            {formatMoney(p.priceCents)}
          </p>
          {!p.inStock ? (
            <p className="rounded-full bg-app-raised px-2 py-0.5 text-xs font-semibold text-app-danger">
              Out of stock
            </p>
          ) : p.stock <= LOW_STOCK ? (
            <p className="text-xs font-semibold text-app-warning">Only {p.stock} left</p>
          ) : null}
        </div>
        {actions}
      </div>
    </article>
  );
}
