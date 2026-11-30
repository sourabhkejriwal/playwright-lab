/** Shipping address rules, shared by the checkout form and POST /api/shop/orders. */
export const COUNTRIES = [
  { id: 'US', label: 'United States', postalLabel: 'ZIP code', postalError: 'Enter a valid ZIP code' },
  { id: 'GB', label: 'United Kingdom', postalLabel: 'Postcode', postalError: 'Enter a valid UK postcode' },
] as const;
export type CountryId = (typeof COUNTRIES)[number]['id'];

const US_ZIP = /^\d{5}(-\d{4})?$/;
const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i;

export interface AddressInput {
  fullName?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

/** Field → message for every problem; empty when the address is valid. */
export function validateAddress(a: AddressInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const blank = (v: string | undefined) => !v || !v.trim();
  if (blank(a.fullName)) errors.fullName = 'Enter your full name';
  if (blank(a.line1)) errors.line1 = 'Enter your street address';
  if (blank(a.city)) errors.city = 'Enter your town or city';
  const country = COUNTRIES.find((c) => c.id === a.country);
  if (!country) {
    errors.country = 'Choose a country';
    return errors;
  }
  if (country.id === 'US' && blank(a.state)) errors.state = 'Enter your state';
  const postal = a.postalCode?.trim() ?? '';
  const ok = country.id === 'US' ? US_ZIP.test(postal) : UK_POSTCODE.test(postal);
  if (!ok) errors.postalCode = country.postalError;
  return errors;
}
