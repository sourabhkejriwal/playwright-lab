/** Request bodies for the shop API. */
import { z } from 'zod';
import { validateAddress } from './address';
import { DELIVERY_IDS, MAX_LINE_QUANTITY } from './pricing';

const quantity = z
  .number({ message: 'Quantity must be a number' })
  .int('Quantity must be a whole number')
  .min(1, 'Quantity must be at least 1')
  .max(MAX_LINE_QUANTITY, `You can buy up to ${MAX_LINE_QUANTITY} at a time`);

export const CartAdd = z.object({
  productId: z.string({ message: 'Required' }).min(1, 'Required'),
  size: z.string().nullish(),
  color: z.string().nullish(),
  quantity: quantity.default(1),
});

export const CartUpdate = z.object({ quantity });

export const CouponBody = z.object({
  code: z.string({ message: 'Enter a code' }).trim().min(1, 'Enter a code').max(40),
});

export const WishlistAdd = z.object({ productId: z.string({ message: 'Required' }).min(1, 'Required') });

export const ReviewBody = z.object({
  rating: z
    .number({ message: 'Choose a rating' })
    .int('Choose a rating')
    .min(1, 'Choose a rating')
    .max(5, 'Choose a rating'),
  body: z
    .string({ message: 'Write a few words about the product' })
    .trim()
    .min(10, 'Write at least 10 characters')
    .max(1000, 'Keep it under 1000 characters'),
});

const text = (max: number) => z.string().trim().max(max);

export const Shipping = z
  .object({
    fullName: text(100),
    line1: text(120),
    line2: text(120).optional(),
    city: text(80),
    state: text(40).optional(),
    postalCode: text(12),
    country: z.enum(['US', 'GB'], { message: 'Choose a country' }),
  })
  .superRefine((value, ctx) => {
    for (const [field, message] of Object.entries(validateAddress(value))) {
      ctx.addIssue({ code: 'custom', path: [field], message });
    }
  });

export const OrderBody = z.object({
  shipping: Shipping,
  delivery: z.enum(DELIVERY_IDS, { message: `One of: ${DELIVERY_IDS.join(', ')}` }).default('standard'),
  paymentToken: z.string({ message: 'Required' }).min(1, 'Required'),
});
