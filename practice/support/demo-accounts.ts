/**
 * The arena's shared demo accounts. Anyone can log in with them, so:
 * - their password and two-factor settings can't be changed, and their app data resets daily;
 * - other people may be using them at the same time. When a test needs data nobody else touches,
 *   use the `account` fixture instead: it signs up a brand-new user for each test.
 */
export const DEMO_PASSWORD = 'Demo-pass-1';

/** The authenticator-app secret of the TOTP demo user (base32). */
export const DEMO_TOTP_SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';

export const demo = {
  /** Plain login, no two-factor. */
  standard: { email: 'demo@inbox.test', password: DEMO_PASSWORD },
  /** Two-factor with an authenticator app: generate codes from DEMO_TOTP_SECRET. */
  totp: { email: 'demo-totp@inbox.test', password: DEMO_PASSWORD },
  /** Two-factor with email codes, readable at /inbox/demo-email@inbox.test. */
  emailCode: { email: 'demo-email@inbox.test', password: DEMO_PASSWORD },
  /** Always refused with "This account is locked. Contact support to unlock it." */
  locked: { email: 'demo-locked@inbox.test', password: DEMO_PASSWORD },
} as const;

/** Where tests/auth.setup.ts saves the logged-in demo user's cookies. */
export const DEMO_STATE = '.auth/demo.json';

export interface Credentials {
  email: string;
  password: string;
}
