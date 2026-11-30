/**
 * The checkout page and the hosted card fields (/apps/shop/payment-frame, in an iframe) talk with postMessage.
 * Both check the message's origin, so only same-origin windows can drive the form.
 *
 *   frame → parent  { source: 'northpeak-pay', type: 'ready' }                 the fields are on screen
 *   parent → frame  { source: 'northpeak-checkout', type: 'tokenize' }         "Place order" was pressed
 *   frame → parent  { source: 'northpeak-pay', type: 'token', token, brand, last4 }
 *   frame → parent  { source: 'northpeak-pay', type: 'invalid' }               the frame shows the field errors
 *
 * Test cards: 4242 4242 4242 4242 → tok_visa (approved), 4000 0000 0000 0002 → tok_declined (declined).
 */
export const FRAME_SOURCE = 'northpeak-pay';
export const CHECKOUT_SOURCE = 'northpeak-checkout';

export type FrameMessage =
  | { source: typeof FRAME_SOURCE; type: 'ready' }
  | { source: typeof FRAME_SOURCE; type: 'token'; token: string; brand: string; last4: string }
  | { source: typeof FRAME_SOURCE; type: 'invalid' };

export type CheckoutMessage = { source: typeof CHECKOUT_SOURCE; type: 'tokenize' };

export const TEST_CARDS: Record<string, string> = {
  '4242424242424242': 'tok_visa',
  '4000000000000002': 'tok_declined',
};

export function luhnValid(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return digits.length >= 12 && sum % 10 === 0;
}
