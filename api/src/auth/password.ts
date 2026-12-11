import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, len: number, o: object) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, LEN = 32;

/** Stored as scrypt$N$r$p$salt$hash (base64). */
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, LEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${h.toString('base64')}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [alg, n, r, p, salt, hash] = stored.split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const want = Buffer.from(hash, 'base64');
  const got = await scrypt(pw, Buffer.from(salt, 'base64'), want.length, { N: +n, r: +r, p: +p });
  return got.length === want.length && timingSafeEqual(got, want);
}

/** At least 8 characters with a letter and a digit. */
export const PASSWORD_RULE = /^(?=.*[A-Za-z])(?=.*\d).{8,128}$/;
export const USERNAME_RULE = /^[a-z0-9._-]{3,30}$/;

/** Turns "91234567", "96891234567" or "+968 9123 4567" into +968XXXXXXXX, else null. */
export function asOmanPhone(s: string) {
  const d = s.replace(/[\s-]/g, '');
  if (/^\+?968\d{8}$/.test(d)) return `+${d.replace(/^\+/, '')}`;
  if (/^\d{8}$/.test(d)) return `+968${d}`;
  return null;
}
