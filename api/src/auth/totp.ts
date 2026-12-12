import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

/** Authenticator-app codes (TOTP, RFC 6238: SHA-1, 6 digits, 30 s), as used by Google/Microsoft Authenticator. */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32(buf: Buffer) {
  let bits = 0, value = 0, out = '';
  for (const b of buf) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function unbase32(s: string) {
  const clean = s.replace(/[\s=-]/g, '').toUpperCase();
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const c of clean) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error('bad base32');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export const newSecret = () => base32(randomBytes(20));
export const stepAt = (now = Date.now()) => Math.floor(now / 30_000);

export function hotp(secret: string, counter: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', unbase32(secret)).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

/** The step the code belongs to (now, or one step either side for clock drift), or null. */
export function matchStep(secret: string, code: string, now = Date.now()): number | null {
  const c = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const s = stepAt(now);
  for (const st of [s, s - 1, s + 1]) {
    if (timingSafeEqual(Buffer.from(hotp(secret, st)), Buffer.from(c))) return st;
  }
  return null;
}

export const otpauthUrl = (secret: string, account: string, issuer = 'Rahelah') =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

/** Ten one-time recovery codes like 7KQ4-M2XD, plus their hashes for storage. */
export function recoveryCodes() {
  const codes = Array.from({ length: 10 }, () => { const r = base32(randomBytes(5)); return `${r.slice(0, 4)}-${r.slice(4, 8)}`; });
  return { codes, hashes: codes.map(hashRecovery) };
}
export const hashRecovery = (c: string) => createHash('sha256').update(c.replace(/[\s-]/g, '').toUpperCase()).digest('hex');
