/** Shapes the shop's API returns. Shared by the server, the pages and the islands. */

export const CATEGORIES = [
  { id: 'jackets', label: 'Jackets' },
  { id: 'footwear', label: 'Footwear' },
  { id: 'packs', label: 'Packs' },
  { id: 'camping', label: 'Camping' },
  { id: 'accessories', label: 'Accessories' },
] as const;
export type CategoryId = (typeof CATEGORIES)[number]['id'];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [CategoryId, ...CategoryId[]];
export const categoryLabel = (id: string): string => CATEGORIES.find((c) => c.id === id)?.label ?? id;

export const SORTS = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'price_asc', label: 'Price: low to high' },
  { id: 'price_desc', label: 'Price: high to low' },
  { id: 'rating', label: 'Top rated' },
] as const;
export type SortId = (typeof SORTS)[number]['id'];
export const SORT_IDS = SORTS.map((s) => s.id) as [SortId, ...SortId[]];

export interface ProductColor {
  name: string;
  /** Swatch colour: product data, used only to paint the product illustration. */
  hex: string;
}

export interface ProductSummary {
  id: string;
  name: string;
  category: CategoryId;
  priceCents: number;
  /** Average rating, one decimal (4.7). */
  rating: number;
  reviewCount: number;
  /** Units this caller can still buy: the catalogue stock minus what this account has already ordered. */
  stock: number;
  inStock: boolean;
  sizes: string[];
  colors: ProductColor[];
  /** Which illustration to draw. */
  art: string;
  /** Only for a signed-in caller; false otherwise. */
  wishlisted: boolean;
}

export interface Review {
  id: string;
  author: string;
  rating: number;
  body: string;
  createdAt: string;
  /** True for the caller's own review. */
  mine: boolean;
}

export interface ProductDetail extends ProductSummary {
  description: string;
  details: string[];
  reviews: Review[];
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  category: CategoryId;
  art: string;
  size: string | null;
  color: string | null;
  colorHex: string | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
  /** Units the caller can buy in total (stock minus their holds). */
  stock: number;
}

export interface Totals {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

export interface AppliedCoupon {
  code: string;
  description: string;
}

export interface Cart {
  items: CartItem[];
  /** Total quantity: what the header badge shows. */
  count: number;
  coupon: AppliedCoupon | null;
  /** With standard delivery. */
  totals: Totals;
}

export interface Address {
  fullName: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postalCode: string;
  country: 'US' | 'GB';
}

export type OrderStatus = 'processing' | 'shipped' | 'delivered';

export interface OrderItem {
  productId: string;
  name: string;
  size: string | null;
  color: string | null;
  unitPriceCents: number;
  quantity: number;
}

export interface OrderSummary {
  id: string;
  number: string;
  status: OrderStatus;
  itemCount: number;
  totalCents: number;
  createdAt: string;
}

export interface Order extends OrderSummary, Totals {
  items: OrderItem[];
  coupon: string | null;
  delivery: string;
  address: Address;
  payment: { brand: string; last4: string };
}
