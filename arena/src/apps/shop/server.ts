/**
 * Server logic for the shop, shared by its pages and its API routes.
 *
 * Stock model: the catalogue's `stock` is never decremented. Placing an order adds the ordered quantities to
 * `shop_stock_holds` for that user, and everything a user sees uses `stock − their holds`. One account can
 * sell a product out for itself (and test that), but never for anyone else. POST /api/shop/reset clears it.
 */
import type { Db } from '~/lib/db';
import { getDb } from '~/lib/db';
import { apiError } from '~/lib/http';
import { newId, numericCode } from '~/lib/crypto';
import type { User } from '~/lib/auth/users';
import { checkCoupon, computeTotals, MAX_LINE_QUANTITY, type DeliveryId } from './pricing';
import type {
  Address,
  Cart,
  CartItem,
  CategoryId,
  Order,
  OrderItem,
  OrderStatus,
  OrderSummary,
  Page,
  ProductColor,
  ProductDetail,
  ProductSummary,
  Review,
  SortId,
} from './types';

/** A failure with an HTTP status and a stable code; API routes turn it into the arena's error JSON. */
export class ShopError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

/** Runs a handler body and turns a ShopError into its JSON response. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ShopError) return apiError(error.status, error.code, error.message, error.fields);
    throw error;
  }
}

const productNotFound = () => new ShopError(404, 'not_found', 'Product not found.');

// ---------------------------------------------------------------- products

interface ProductRow {
  id: string;
  name: string;
  category: CategoryId;
  description: string;
  details: string[];
  price_cents: number;
  rating_tenths: number;
  review_count: number;
  stock: number;
  sizes: string[];
  colors: ProductColor[];
  art: string;
  held: number;
  wishlisted: boolean;
}

const PRODUCT_COLUMNS = `p.id, p.name, p.category, p.description, p.details, p.price_cents, p.rating_tenths,
  p.review_count, p.stock, p.sizes, p.colors, p.art,
  COALESCE(h.quantity, 0)::integer AS held, (w.product_id IS NOT NULL) AS wishlisted`;
// $1 is the caller's user id, or null for an anonymous caller (then nothing joins).
const PRODUCT_JOINS = `FROM shop_products p
  LEFT JOIN shop_stock_holds h ON h.product_id = p.id AND h.user_id = $1
  LEFT JOIN shop_wishlist w ON w.product_id = p.id AND w.user_id = $1`;

function toSummary(row: ProductRow): ProductSummary {
  const stock = Math.max(0, row.stock - row.held);
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    priceCents: row.price_cents,
    rating: row.rating_tenths / 10,
    reviewCount: row.review_count,
    stock,
    inStock: stock > 0,
    sizes: row.sizes,
    colors: row.colors,
    art: row.art,
    wishlisted: !!row.wishlisted,
  };
}

/** Escapes LIKE wildcards in user input. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);

export interface ProductQuery {
  q?: string;
  categories?: CategoryId[];
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  sort?: SortId;
  page: number;
  pageSize: number;
}

/** Delay for every page after the first, so the "Load more" loading state is visible (deterministic). */
export const LOAD_MORE_DELAY_MS = 600;

export async function listProducts(
  query: ProductQuery,
  userId: string | null,
): Promise<Page<ProductSummary>> {
  const db = await getDb();
  const params: unknown[] = [userId];
  const where: string[] = [];
  const add = (v: unknown) => `$${params.push(v)}`;

  const q = query.q?.trim() ?? '';
  for (const w of words(q)) {
    const p = add(`%${likeEscape(w)}%`);
    where.push(
      `(lower(p.name) LIKE ${p} OR p.category LIKE ${p} OR lower(p.tags) LIKE ${p} OR lower(p.description) LIKE ${p})`,
    );
  }
  if (query.categories?.length) where.push(`p.category = ANY(${add(query.categories)}::text[])`);
  if (query.minPrice !== undefined) where.push(`p.price_cents >= ${add(query.minPrice)}`);
  if (query.maxPrice !== undefined) where.push(`p.price_cents <= ${add(query.maxPrice)}`);
  if (query.inStock) where.push('p.stock - COALESCE(h.quantity, 0) > 0');
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  // Counted before the ORDER BY adds its own parameters: every bound parameter must appear in the statement.
  const countRow = await db.one<{ total: number }>(
    `SELECT COUNT(*)::integer AS total ${PRODUCT_JOINS} ${whereSql}`,
    params,
  );

  let order: string;
  switch (query.sort) {
    case 'price_asc':
      order = 'p.price_cents ASC, p.popularity DESC, p.id';
      break;
    case 'price_desc':
      order = 'p.price_cents DESC, p.popularity DESC, p.id';
      break;
    case 'rating':
      order = 'p.rating_tenths DESC, p.review_count DESC, p.id';
      break;
    default:
      order = q ? `${relevanceRank(q, add)}, p.popularity DESC, p.id` : 'p.popularity DESC, p.id';
  }

  const limit = add(query.pageSize);
  const offset = add((query.page - 1) * query.pageSize);
  const rows = await db.query<ProductRow>(
    `SELECT ${PRODUCT_COLUMNS} ${PRODUCT_JOINS} ${whereSql} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  return {
    items: rows.map(toSummary),
    page: query.page,
    pageSize: query.pageSize,
    total: countRow?.total ?? 0,
  };
}

/** Name starts with the query, then a word in the name does, then the name contains it, then anything else. */
function relevanceRank(q: string, add: (v: unknown) => string): string {
  const text = likeEscape(q.toLowerCase());
  const starts = add(`${text}%`);
  const wordStarts = add(`% ${text}%`);
  const contains = add(`%${text}%`);
  return `CASE WHEN lower(p.name) LIKE ${starts} THEN 0 WHEN lower(p.name) LIKE ${wordStarts} THEN 1
    WHEN lower(p.name) LIKE ${contains} THEN 2 ELSE 3 END`;
}

export interface Suggestion {
  id: string;
  name: string;
  category: CategoryId;
}

/** Up to 6 products whose name matches every word typed, best match first. */
export async function suggestions(q: string): Promise<Suggestion[]> {
  const terms = words(q);
  if (!terms.length) return [];
  const db = await getDb();
  const params: unknown[] = [];
  const add = (v: unknown) => `$${params.push(v)}`;
  const where = terms.map((w) => `lower(p.name) LIKE ${add(`%${likeEscape(w)}%`)}`).join(' AND ');
  return db.query<Suggestion>(
    `SELECT p.id, p.name, p.category FROM shop_products p WHERE ${where}
     ORDER BY ${relevanceRank(q.trim(), add)}, p.popularity DESC, p.id LIMIT 6`,
    params,
  );
}

async function productRow(db: Db, id: string, userId: string | null): Promise<ProductRow | undefined> {
  return db.one<ProductRow>(`SELECT ${PRODUCT_COLUMNS} ${PRODUCT_JOINS} WHERE p.id = $2`, [userId, id]);
}

export async function getProduct(id: string, userId: string | null): Promise<ProductDetail | null> {
  const db = await getDb();
  const row = await productRow(db, id, userId);
  if (!row) return null;
  const own = userId
    ? await db.query<{ id: string; author: string; rating: number; body: string; created_at: Date }>(
        'SELECT id, author, rating, body, created_at FROM shop_reviews WHERE user_id = $1 AND product_id = $2',
        [userId, id],
      )
    : [];
  const shared = await db.query<{
    id: string;
    author: string;
    rating: number;
    body: string;
    days_ago: number;
  }>(
    'SELECT id, author, rating, body, days_ago FROM shop_catalog_reviews WHERE product_id = $1 ORDER BY days_ago, id',
    [id],
  );
  const day = 86_400_000;
  const today = Math.floor(Date.now() / day) * day;
  const reviews: Review[] = [
    ...own.map((r) => ({ ...toReview(r), mine: true })),
    ...shared.map((r) => ({
      id: r.id,
      author: r.author,
      rating: r.rating,
      body: r.body,
      createdAt: new Date(today - r.days_ago * day).toISOString(),
      mine: false,
    })),
  ];
  return { ...toSummary(row), description: row.description, details: row.details, reviews };
}

function toReview(r: { id: string; author: string; rating: number; body: string; created_at: Date }): Review {
  return {
    id: r.id,
    author: r.author,
    rating: r.rating,
    body: r.body,
    createdAt: new Date(r.created_at).toISOString(),
    mine: true,
  };
}

export async function addReview(
  user: User,
  productId: string,
  input: { rating: number; body: string },
): Promise<Review> {
  const db = await getDb();
  if (!(await productRow(db, productId, user.id))) throw productNotFound();
  const existing = await db.one('SELECT id FROM shop_reviews WHERE user_id = $1 AND product_id = $2', [
    user.id,
    productId,
  ]);
  if (existing) throw new ShopError(409, 'already_reviewed', 'You have already reviewed this product.');
  const row = await db.one<{ id: string; author: string; rating: number; body: string; created_at: Date }>(
    `INSERT INTO shop_reviews (id, user_id, product_id, author, rating, body) VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, author, rating, body, created_at`,
    [newId('rev'), user.id, productId, user.name, input.rating, input.body.trim()],
  );
  return toReview(row!);
}

// ---------------------------------------------------------------- per-user setup

/** Seeds a user's default shop data the first time they use the shop. Safe to call on every request. */
export async function ensureShopUser(user: User): Promise<void> {
  const db = await getDb();
  if (await db.one('SELECT user_id FROM shop_profiles WHERE user_id = $1', [user.id])) return;
  await db.tx(async (tx) => {
    const inserted = await tx.query(
      'INSERT INTO shop_profiles (user_id) VALUES ($1) ON CONFLICT DO NOTHING RETURNING user_id',
      [user.id],
    );
    if (inserted.length) await seedDefaults(tx, user);
  });
}

/** Every account starts with two past orders (one delivered, one shipped) and an empty cart and wishlist. */
const SEED_ORDERS: {
  number: string;
  status: OrderStatus;
  daysAgo: number;
  delivery: DeliveryId;
  items: { productId: string; size: string | null; color: string; quantity: number }[];
}[] = [
  {
    number: 'NP-318204',
    status: 'delivered',
    daysAgo: 24,
    delivery: 'standard',
    items: [
      { productId: 'trail-merino-socks', size: 'M', color: 'Charcoal', quantity: 2 },
      { productId: 'tarn-insulated-bottle', size: null, color: 'Glacier', quantity: 1 },
    ],
  },
  {
    number: 'NP-472951',
    status: 'shipped',
    daysAgo: 3,
    delivery: 'standard',
    items: [{ productId: 'cirque-35-daypack', size: 'M/L', color: 'Forest', quantity: 1 }],
  },
];

async function seedDefaults(db: Db, user: User): Promise<void> {
  const address: Address = {
    fullName: user.name,
    line1: '42 Alder Way',
    city: 'Portland',
    state: 'OR',
    postalCode: '97205',
    country: 'US',
  };
  for (const seed of SEED_ORDERS) {
    const products = await db.query<{ id: string; name: string; price_cents: number }>(
      'SELECT id, name, price_cents FROM shop_products WHERE id = ANY($1::text[])',
      [seed.items.map((i) => i.productId)],
    );
    const lines = seed.items.map((i) => {
      const p = products.find((x) => x.id === i.productId)!;
      return { ...i, name: p.name, unitPriceCents: p.price_cents };
    });
    const orderId = newId('ord');
    const t = computeTotals(lines, null, seed.delivery);
    await db.query(
      `INSERT INTO shop_orders (id, user_id, number, status, subtotal_cents, discount_cents, shipping_cents, tax_cents,
         total_cents, coupon_code, delivery, address, payment, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10, $11, $12, now() - make_interval(days => $13))`,
      [
        orderId,
        user.id,
        seed.number,
        seed.status,
        t.subtotalCents,
        t.discountCents,
        t.shippingCents,
        t.taxCents,
        t.totalCents,
        seed.delivery,
        JSON.stringify(address),
        JSON.stringify({ brand: 'Visa', last4: '4242' }),
        seed.daysAgo,
      ],
    );
    await insertOrderItems(db, user.id, orderId, lines);
  }
}

async function insertOrderItems(
  db: Db,
  userId: string,
  orderId: string,
  lines: {
    productId: string;
    name: string;
    size: string | null;
    color: string | null;
    unitPriceCents: number;
    quantity: number;
  }[],
): Promise<void> {
  for (const [position, l] of lines.entries()) {
    await db.query(
      `INSERT INTO shop_order_items (id, order_id, user_id, product_id, name, size, color, unit_price_cents, quantity, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        newId('oi'),
        orderId,
        userId,
        l.productId,
        l.name,
        l.size,
        l.color,
        l.unitPriceCents,
        l.quantity,
        position,
      ],
    );
  }
}

/** Wipes the caller's shop data (cart, coupon, wishlist, orders, reviews, stock holds) and re-seeds the defaults. */
export async function resetShop(user: User): Promise<void> {
  const db = await getDb();
  await db.tx(async (tx) => {
    for (const table of [
      'shop_cart_items',
      'shop_wishlist',
      'shop_orders',
      'shop_reviews',
      'shop_stock_holds',
      'shop_profiles',
    ]) {
      await tx.query(`DELETE FROM ${table} WHERE user_id = $1`, [user.id]);
    }
    await tx.query('INSERT INTO shop_profiles (user_id) VALUES ($1)', [user.id]);
    await seedDefaults(tx, user);
  });
}

// ---------------------------------------------------------------- cart

interface CartRow {
  id: string;
  product_id: string;
  size: string | null;
  color: string | null;
  quantity: number;
  name: string;
  category: CategoryId;
  art: string;
  price_cents: number;
  colors: ProductColor[];
  available: number;
}

async function cartRows(db: Db, userId: string): Promise<CartRow[]> {
  return db.query<CartRow>(
    `SELECT c.id, c.product_id, c.size, c.color, c.quantity, p.name, p.category, p.art, p.price_cents, p.colors,
       GREATEST(p.stock - COALESCE(h.quantity, 0), 0)::integer AS available
     FROM shop_cart_items c
     JOIN shop_products p ON p.id = c.product_id
     LEFT JOIN shop_stock_holds h ON h.user_id = c.user_id AND h.product_id = c.product_id
     WHERE c.user_id = $1 AND c.removed_at IS NULL
     ORDER BY c.created_at, c.id`,
    [userId],
  );
}

export async function getCart(userId: string, db?: Db): Promise<Cart> {
  db ??= await getDb();
  const rows = await cartRows(db, userId);
  const profile = await db.one<{ coupon_code: string | null }>(
    'SELECT coupon_code FROM shop_profiles WHERE user_id = $1',
    [userId],
  );
  const items: CartItem[] = rows.map((r) => ({
    id: r.id,
    productId: r.product_id,
    name: r.name,
    category: r.category,
    art: r.art,
    size: r.size,
    color: r.color,
    colorHex: r.colors.find((c) => c.name === r.color)?.hex ?? null,
    unitPriceCents: r.price_cents,
    quantity: r.quantity,
    lineTotalCents: r.price_cents * r.quantity,
    stock: r.available,
  }));
  const code = profile?.coupon_code ?? null;
  const check = code ? checkCoupon(code) : null;
  const coupon = check?.ok ? check.coupon : null;
  return {
    items,
    count: items.reduce((n, i) => n + i.quantity, 0),
    coupon,
    totals: computeTotals(items, coupon?.code ?? null),
  };
}

/** Total quantity in the cart: what the header badge shows. */
export async function cartCount(userId: string): Promise<number> {
  const db = await getDb();
  const row = await db.one<{ n: number }>(
    'SELECT COALESCE(SUM(quantity), 0)::integer AS n FROM shop_cart_items WHERE user_id = $1 AND removed_at IS NULL',
    [userId],
  );
  return row?.n ?? 0;
}

function stockError(available: number, name: string): ShopError {
  return available <= 0
    ? new ShopError(409, 'out_of_stock', `${name} is out of stock.`)
    : new ShopError(409, 'insufficient_stock', `Only ${available} left in stock.`);
}

/** Removed lines can be restored for a minute; after that they are purged. */
async function purgeRemoved(db: Db, userId: string): Promise<void> {
  await db.query(
    "DELETE FROM shop_cart_items WHERE user_id = $1 AND removed_at < now() - interval '1 minute'",
    [userId],
  );
}

export async function addToCart(
  userId: string,
  input: { productId: string; size?: string | null; color?: string | null; quantity: number },
): Promise<{ itemId: string; cart: Cart }> {
  const db = await getDb();
  await purgeRemoved(db, userId);
  const product = await productRow(db, input.productId, userId);
  if (!product) throw productNotFound();

  let size: string | null = null;
  if (product.sizes.length) {
    if (!input.size)
      throw new ShopError(422, 'validation_failed', 'Choose a size.', { size: 'Choose a size' });
    if (!product.sizes.includes(input.size)) {
      throw new ShopError(422, 'validation_failed', 'That size is not available.', {
        size: `Choose one of: ${product.sizes.join(', ')}`,
      });
    }
    size = input.size;
  }
  let color: string | null = product.colors[0]?.name ?? null;
  if (input.color) {
    if (!product.colors.some((c) => c.name === input.color)) {
      throw new ShopError(422, 'validation_failed', 'That colour is not available.', {
        color: `Choose one of: ${product.colors.map((c) => c.name).join(', ')}`,
      });
    }
    color = input.color;
  }

  const available = Math.max(0, product.stock - product.held);
  const rows = (await cartRows(db, userId)).filter((r) => r.product_id === product.id);
  const inCart = rows.reduce((n, r) => n + r.quantity, 0);
  if (inCart + input.quantity > available) throw stockError(available - inCart, product.name);

  const same = rows.find((r) => r.size === size && r.color === color);
  let itemId: string;
  if (same) {
    if (same.quantity + input.quantity > MAX_LINE_QUANTITY) {
      throw new ShopError(409, 'quantity_limit', `You can add up to ${MAX_LINE_QUANTITY} of each item.`);
    }
    itemId = same.id;
    await db.query('UPDATE shop_cart_items SET quantity = quantity + $3 WHERE id = $1 AND user_id = $2', [
      same.id,
      userId,
      input.quantity,
    ]);
  } else {
    itemId = newId('ci');
    await db.query(
      'INSERT INTO shop_cart_items (id, user_id, product_id, size, color, quantity) VALUES ($1, $2, $3, $4, $5, $6)',
      [itemId, userId, product.id, size, color, input.quantity],
    );
  }
  return { itemId, cart: await getCart(userId, db) };
}

const cartItemNotFound = () => new ShopError(404, 'not_found', 'Cart item not found.');

export async function updateCartItem(userId: string, itemId: string, quantity: number): Promise<Cart> {
  const db = await getDb();
  const rows = await cartRows(db, userId);
  const item = rows.find((r) => r.id === itemId);
  if (!item) throw cartItemNotFound();
  const others = rows.filter((r) => r.product_id === item.product_id && r.id !== itemId);
  const available = item.available - others.reduce((n, r) => n + r.quantity, 0);
  if (quantity > available) throw stockError(available, item.name);
  await db.query('UPDATE shop_cart_items SET quantity = $3 WHERE id = $1 AND user_id = $2', [
    itemId,
    userId,
    quantity,
  ]);
  return getCart(userId, db);
}

export async function removeCartItem(userId: string, itemId: string): Promise<Cart> {
  const db = await getDb();
  const removed = await db.query(
    'UPDATE shop_cart_items SET removed_at = now() WHERE id = $1 AND user_id = $2 AND removed_at IS NULL RETURNING id',
    [itemId, userId],
  );
  if (!removed.length) throw cartItemNotFound();
  return getCart(userId, db);
}

/** Undo for a removal. If the same variant was added again meanwhile, the quantities are merged. */
export async function restoreCartItem(userId: string, itemId: string): Promise<Cart> {
  const db = await getDb();
  await purgeRemoved(db, userId);
  const item = await db.one<{
    product_id: string;
    size: string | null;
    color: string | null;
    quantity: number;
  }>(
    'SELECT product_id, size, color, quantity FROM shop_cart_items WHERE id = $1 AND user_id = $2 AND removed_at IS NOT NULL',
    [itemId, userId],
  );
  if (!item) throw new ShopError(404, 'not_found', 'Nothing to restore: the item was not removed recently.');
  const twin = await db.one<{ id: string; quantity: number }>(
    `SELECT id, quantity FROM shop_cart_items WHERE user_id = $1 AND product_id = $2 AND removed_at IS NULL
       AND size IS NOT DISTINCT FROM $3 AND color IS NOT DISTINCT FROM $4`,
    [userId, item.product_id, item.size, item.color],
  );
  if (twin) {
    await db.query(
      'UPDATE shop_cart_items SET quantity = LEAST($3, quantity + $4) WHERE id = $1 AND user_id = $2',
      [twin.id, userId, MAX_LINE_QUANTITY, item.quantity],
    );
    await db.query('DELETE FROM shop_cart_items WHERE id = $1 AND user_id = $2', [itemId, userId]);
  } else {
    await db.query('UPDATE shop_cart_items SET removed_at = NULL WHERE id = $1 AND user_id = $2', [
      itemId,
      userId,
    ]);
  }
  return getCart(userId, db);
}

export async function clearCart(userId: string): Promise<Cart> {
  const db = await getDb();
  await db.query('DELETE FROM shop_cart_items WHERE user_id = $1', [userId]);
  await db.query('UPDATE shop_profiles SET coupon_code = NULL WHERE user_id = $1', [userId]);
  return getCart(userId, db);
}

export async function applyCoupon(userId: string, code: string): Promise<Cart> {
  const check = checkCoupon(code);
  if (!check.ok) throw new ShopError(422, check.code, check.message, { code: check.message });
  const db = await getDb();
  await db.query('UPDATE shop_profiles SET coupon_code = $2 WHERE user_id = $1', [userId, check.coupon.code]);
  return getCart(userId, db);
}

export async function removeCoupon(userId: string): Promise<Cart> {
  const db = await getDb();
  await db.query('UPDATE shop_profiles SET coupon_code = NULL WHERE user_id = $1', [userId]);
  return getCart(userId, db);
}

// ---------------------------------------------------------------- wishlist

export async function listWishlist(userId: string): Promise<ProductSummary[]> {
  const db = await getDb();
  const rows = await db.query<ProductRow>(
    `SELECT ${PRODUCT_COLUMNS} ${PRODUCT_JOINS} WHERE w.user_id = $1 ORDER BY w.created_at DESC, p.id`,
    [userId],
  );
  return rows.map(toSummary);
}

export async function addToWishlist(userId: string, productId: string): Promise<void> {
  const db = await getDb();
  if (!(await productRow(db, productId, userId))) throw productNotFound();
  await db.query('INSERT INTO shop_wishlist (user_id, product_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [
    userId,
    productId,
  ]);
}

export async function removeFromWishlist(userId: string, productId: string): Promise<void> {
  const db = await getDb();
  const rows = await db.query(
    'DELETE FROM shop_wishlist WHERE user_id = $1 AND product_id = $2 RETURNING product_id',
    [userId, productId],
  );
  if (!rows.length) throw new ShopError(404, 'not_found', 'That product is not on your wishlist.');
}

// ---------------------------------------------------------------- orders

/** Test payment tokens. The payment iframe turns test card numbers into these; API tests can send them directly. */
export const PAYMENT_TOKENS: Record<string, { brand: string; last4: string; declined?: boolean }> = {
  tok_visa: { brand: 'Visa', last4: '4242' },
  tok_declined: { brand: 'Visa', last4: '0002', declined: true },
};

interface OrderRow {
  id: string;
  number: string;
  status: OrderStatus;
  subtotal_cents: number;
  discount_cents: number;
  shipping_cents: number;
  tax_cents: number;
  total_cents: number;
  coupon_code: string | null;
  delivery: string;
  address: Address;
  payment: { brand: string; last4: string };
  created_at: Date;
  item_count: number;
}

function toOrderSummary(r: OrderRow): OrderSummary {
  return {
    id: r.id,
    number: r.number,
    status: r.status,
    itemCount: r.item_count,
    totalCents: r.total_cents,
    createdAt: new Date(r.created_at).toISOString(),
  };
}

const ORDER_SELECT = `SELECT o.*, (SELECT COALESCE(SUM(quantity), 0)::integer FROM shop_order_items i
  WHERE i.order_id = o.id) AS item_count FROM shop_orders o`;

export async function listOrders(
  userId: string,
  page: number,
  pageSize: number,
): Promise<Page<OrderSummary>> {
  const db = await getDb();
  const total = await db.one<{ n: number }>(
    'SELECT COUNT(*)::integer AS n FROM shop_orders WHERE user_id = $1',
    [userId],
  );
  const rows = await db.query<OrderRow>(
    `${ORDER_SELECT} WHERE o.user_id = $1 ORDER BY o.created_at DESC, o.id LIMIT $2 OFFSET $3`,
    [userId, pageSize, (page - 1) * pageSize],
  );
  return { items: rows.map(toOrderSummary), page, pageSize, total: total?.n ?? 0 };
}

/** By id (`ord_…`) or by order number (`NP-123456`). Another user's order is simply not found. */
export async function getOrder(userId: string, idOrNumber: string, db?: Db): Promise<Order | null> {
  db ??= await getDb();
  const row = await db.one<OrderRow>(
    `${ORDER_SELECT} WHERE o.user_id = $1 AND (o.id = $2 OR o.number = $2)`,
    [userId, idOrNumber],
  );
  if (!row) return null;
  const items = await db.query<{
    product_id: string;
    name: string;
    size: string | null;
    color: string | null;
    unit_price_cents: number;
    quantity: number;
  }>(
    'SELECT product_id, name, size, color, unit_price_cents, quantity FROM shop_order_items WHERE order_id = $1 AND user_id = $2 ORDER BY position',
    [row.id, userId],
  );
  return {
    ...toOrderSummary(row),
    items: items.map((i): OrderItem => ({
      productId: i.product_id,
      name: i.name,
      size: i.size,
      color: i.color,
      unitPriceCents: i.unit_price_cents,
      quantity: i.quantity,
    })),
    subtotalCents: row.subtotal_cents,
    discountCents: row.discount_cents,
    shippingCents: row.shipping_cents,
    taxCents: row.tax_cents,
    totalCents: row.total_cents,
    coupon: row.coupon_code,
    delivery: row.delivery,
    address: row.address,
    payment: row.payment,
  };
}

/**
 * Places an order for everything in the caller's cart, atomically: checks the caller's stock, records the order,
 * adds stock holds for the caller, and empties the cart. Payment is checked first (a declined card changes nothing).
 */
export async function placeOrder(
  userId: string,
  input: { shipping: Address; delivery: DeliveryId; paymentToken: string },
): Promise<Order> {
  const payment = PAYMENT_TOKENS[input.paymentToken];
  if (!payment) {
    throw new ShopError(422, 'validation_failed', 'Unknown payment token.', {
      paymentToken: 'Use a token from the payment form, or tok_visa / tok_declined in tests',
    });
  }
  if (payment.declined) throw new ShopError(402, 'card_declined', 'Your card was declined');

  const db = await getDb();
  return db.tx(async (tx) => {
    // Locks this user's profile row, so two orders from the same user can't spend the same stock twice.
    await tx.query('SELECT user_id FROM shop_profiles WHERE user_id = $1 FOR UPDATE', [userId]);
    const cart = await getCart(userId, tx);
    if (!cart.items.length) throw new ShopError(409, 'cart_empty', 'Your cart is empty.');
    const perProduct = new Map<string, { qty: number; stock: number; name: string }>();
    for (const item of cart.items) {
      const entry = perProduct.get(item.productId) ?? { qty: 0, stock: item.stock, name: item.name };
      entry.qty += item.quantity;
      perProduct.set(item.productId, entry);
    }
    for (const p of perProduct.values()) {
      if (p.qty > p.stock) {
        throw p.stock <= 0
          ? new ShopError(409, 'out_of_stock', `${p.name} is out of stock.`)
          : new ShopError(409, 'insufficient_stock', `Only ${p.stock} of ${p.name} left in stock.`);
      }
    }

    const totals = computeTotals(cart.items, cart.coupon?.code ?? null, input.delivery);
    let number = '';
    for (let i = 0; i < 5 && !number; i++) {
      const candidate = `NP-${numericCode(6)}`;
      if (
        !(await tx.one('SELECT id FROM shop_orders WHERE user_id = $1 AND number = $2', [userId, candidate]))
      ) {
        number = candidate;
      }
    }
    const orderId = newId('ord');
    await tx.query(
      `INSERT INTO shop_orders (id, user_id, number, status, subtotal_cents, discount_cents, shipping_cents, tax_cents,
         total_cents, coupon_code, delivery, address, payment)
       VALUES ($1, $2, $3, 'processing', $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        orderId,
        userId,
        number,
        totals.subtotalCents,
        totals.discountCents,
        totals.shippingCents,
        totals.taxCents,
        totals.totalCents,
        cart.coupon?.code ?? null,
        input.delivery,
        JSON.stringify(input.shipping),
        JSON.stringify({ brand: payment.brand, last4: payment.last4 }),
      ],
    );
    await insertOrderItems(tx, userId, orderId, cart.items);
    for (const [productId, p] of perProduct) {
      await tx.query(
        `INSERT INTO shop_stock_holds (user_id, product_id, quantity) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = shop_stock_holds.quantity + EXCLUDED.quantity`,
        [userId, productId, p.qty],
      );
    }
    await tx.query('DELETE FROM shop_cart_items WHERE user_id = $1', [userId]);
    await tx.query('UPDATE shop_profiles SET coupon_code = NULL WHERE user_id = $1', [userId]);
    return (await getOrder(userId, orderId, tx))!;
  });
}
