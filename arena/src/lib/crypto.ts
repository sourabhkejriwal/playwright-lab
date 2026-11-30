import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/** A sortable-enough random id with a readable prefix: `usr_k3j…`. */
export function newId(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString('base64url')}`;
}

/** An unguessable secret for cookies, API tokens and reset links. */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

/** Stored instead of the token itself, so a database leak can't be replayed. */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Constant-time string comparison. */
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A numeric one-time code, e.g. for email OTP. */
export function numericCode(digits = 6): string {
  const n = randomBytes(4).readUInt32BE(0) % 10 ** digits;
  return n.toString().padStart(digits, '0');
}

function appKey(): Buffer {
  const secret = process.env.APP_SECRET;
  if (!secret) {
    if (process.env.VERCEL_ENV === 'production') throw new Error('APP_SECRET must be set in production');
    // Local and test runs only: a fixed key keeps PGLITE_DIR data readable across restarts.
    return createHash('sha256').update('arena-local-development-key').digest();
  }
  return createHash('sha256').update(secret).digest();
}

/** AES-256-GCM encryption for secrets at rest (TOTP seeds). Output: iv.tag.ciphertext, base64url. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', appKey(), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
}

export function decryptSecret(encoded: string): string {
  const [iv, tag, body] = encoded.split('.').map((p) => Buffer.from(p, 'base64url'));
  const decipher = createDecipheriv('aes-256-gcm', appKey(), iv!);
  decipher.setAuthTag(tag!);
  return Buffer.concat([decipher.update(body!), decipher.final()]).toString('utf8');
}

/** HMAC signature for short-lived signed values (e.g. a pending two-factor login). */
export function sign(value: string): string {
  return createHmac('sha256', appKey()).update(value).digest('base64url');
}
