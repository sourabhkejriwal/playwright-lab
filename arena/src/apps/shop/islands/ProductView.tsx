/**
 * The buy box on a product page: size as a radio group, colour as toggle buttons (aria-pressed), a quantity
 * stepper, and "Add to cart", which stays disabled until a size is chosen. Adding updates the header badge.
 */
import { withHydration } from './hydration';
import { useState } from 'react';
import { api, ApiError } from '~/islands/api';
import type { Cart, ProductDetail } from '../types';
import { formatMoney, plural, SHOP_PATH } from '../format';
import { MAX_LINE_QUANTITY } from '../pricing';
import { ProductArt } from './ProductArt';
import { QuantityStepper } from './QuantityStepper';
import { Stars } from './Stars';
import { WishlistToggle } from './WishlistToggle';
import { notifyCartCount } from './cart-events';

function ProductView({ product: p }: { product: ProductDetail }) {
  const [size, setSize] = useState<string | null>(null);
  const [color, setColor] = useState(p.colors[0]?.name ?? null);
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const needsSize = p.sizes.length > 0;
  const max = Math.max(1, Math.min(p.stock, MAX_LINE_QUANTITY));
  const hex = p.colors.find((c) => c.name === color)?.hex ?? 'var(--app-accent)';
  const canAdd = p.inStock && (!needsSize || size !== null) && !busy;

  async function add() {
    setBusy(true);
    setError(null);
    setAdded(null);
    try {
      const res = await api<{ itemId: string; cart: Cart }>('/api/shop/cart', {
        body: { productId: p.id, size, color, quantity },
      });
      notifyCartCount(res.cart.count);
      setAdded(`Added ${quantity} × ${p.name} to your cart.`);
    } catch (e) {
      setError(e instanceof ApiError ? e.body.message : 'Could not add to cart. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-8 md:grid-cols-2">
      <div className="app-card self-start overflow-hidden">
        <ProductArt
          art={p.art}
          color={hex}
          label={`${p.name}${color ? ` in ${color}` : ''}`}
          className="w-full"
        />
      </div>

      <div className="flex flex-col gap-5">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{p.name}</h1>
          <p className="mt-2 flex items-center gap-2 text-sm text-app-muted">
            <Stars rating={p.rating} />
            <span>
              {p.rating} · {plural(p.reviewCount, 'review')}
            </span>
          </p>
          <p data-testid="price" className="mt-3 text-2xl font-bold">
            {formatMoney(p.priceCents)}
          </p>
          <p className="mt-3 text-app-muted">{p.description}</p>
        </div>

        {needsSize && (
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">
              Size{size && <span className="font-normal text-app-muted">: {size}</span>}
            </legend>
            <div className="flex flex-wrap gap-2">
              {p.sizes.map((s) => (
                // The real radio covers its label (opacity 0), so clicks and checks land on the input itself.
                <label key={s} className="relative">
                  <input
                    type="radio"
                    name="size"
                    value={s}
                    checked={size === s}
                    onChange={() => setSize(s)}
                    className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                  <span className="flex h-10 min-w-12 items-center justify-center rounded-lg border border-app-line-strong bg-app-surface px-3 text-sm peer-checked:border-app-accent peer-checked:bg-app-accent peer-checked:text-app-on-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-app-accent">
                    {s}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {p.colors.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-semibold" aria-hidden="true">
              Colour<span className="font-normal text-app-muted">: {color}</span>
            </p>
            <div role="group" aria-label="Colour" className="flex flex-wrap gap-2">
              {p.colors.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  aria-pressed={color === c.name}
                  onClick={() => setColor(c.name)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                    color === c.name ? 'border-app-accent ring-2 ring-app-accent' : 'border-app-line-strong'
                  } bg-app-surface`}
                >
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border border-app-line"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
        )}

        {p.inStock ? (
          <>
            <QuantityStepper value={quantity} max={max} onChange={setQuantity} label="Quantity" showLabel />
            {p.stock <= 5 && (
              <p className="text-sm font-semibold text-app-warning">Only {p.stock} left in stock</p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="app-btn px-6 py-2.5"
                disabled={!canAdd}
                aria-describedby={needsSize && !size ? 'size-hint' : undefined}
                onClick={() => void add()}
              >
                Add to cart
              </button>
              <WishlistToggle productId={p.id} name={p.name} initial={p.wishlisted} text="Save to wishlist" />
            </div>
            {needsSize && !size && (
              <p id="size-hint" className="text-sm text-app-muted">
                Choose a size to add this to your cart.
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-lg border border-app-line bg-app-raised p-4">
            <p className="font-semibold text-app-danger">Out of stock</p>
            <p className="text-sm text-app-muted">Save it to your wishlist and check back soon.</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className="app-btn" disabled>
                Add to cart
              </button>
              <WishlistToggle productId={p.id} name={p.name} initial={p.wishlisted} text="Save to wishlist" />
            </div>
          </div>
        )}

        {added && (
          <p
            role="status"
            className="rounded-lg border border-app-success px-3 py-2 text-sm text-app-success"
          >
            {added} <a href={`${SHOP_PATH}/cart`}>View cart</a>
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg border border-app-danger px-3 py-2 text-sm text-app-danger">
            {error}
          </p>
        )}

        <ul className="list-disc space-y-1 pl-5 text-sm text-app-muted" aria-label="Product details">
          {p.details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default withHydration(ProductView);
