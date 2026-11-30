/**
 * Authenticator-app codes (TOTP, RFC 6238): SHA1, 6 digits, 30-second steps, issuer "Playwright Arena".
 * A code is accepted one step either side of now, and each step works once per user: the step of the last
 * accepted code is stored, and a code for that step or an earlier one is refused as a replay.
 */
import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { getDb } from '../db';

export const TOTP_ISSUER = 'Playwright Arena';
const PERIOD = 30;

function totpFor(secret: string, label: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    label,
    algorithm: 'SHA1',
    digits: 6,
    period: PERIOD,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

/** A new random 160-bit secret, base32 encoded (32 characters). */
export function newTotpSecret(): string {
  return new OTPAuth.Secret({ size: 20 }).base32;
}

export async function totpSetupDetails(
  secret: string,
  email: string,
): Promise<{ secret: string; otpauthUrl: string; qrDataUrl: string }> {
  const otpauthUrl = totpFor(secret, email).toString();
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { margin: 1, width: 220, errorCorrectionLevel: 'M' });
  return { secret, otpauthUrl, qrDataUrl };
}

/** Digits only, so "123 456" and "123456" are the same code. */
export const cleanCode = (code: string): string => code.replace(/[\s-]/g, '');

export type TotpCheck = 'ok' | 'invalid' | 'reused';

/**
 * Checks a code and, when it is right, marks its time step as used for this user. `allowReuse` skips the
 * replay check, for shared demo accounts where several people may type the same code in the same step.
 */
export async function checkTotp(
  userId: string,
  secret: string,
  code: string,
  allowReuse = false,
): Promise<TotpCheck> {
  const token = cleanCode(code);
  if (!/^\d{6}$/.test(token)) return 'invalid';
  const now = Date.now();
  const delta = totpFor(secret, 'check').validate({ token, timestamp: now, window: 1 });
  if (delta === null) return 'invalid';
  if (allowReuse) return 'ok';
  const step = OTPAuth.TOTP.counter({ period: PERIOD, timestamp: now }) + delta;

  // Atomic: only moves last_step forward, so two requests with the same code can't both succeed.
  const db = await getDb();
  const row = await db.one<{ last_step: number }>(
    `INSERT INTO auth_totp_usage (user_id, last_step) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET last_step = EXCLUDED.last_step
       WHERE auth_totp_usage.last_step < EXCLUDED.last_step
     RETURNING last_step`,
    [userId, step],
  );
  return row ? 'ok' : 'reused';
}
