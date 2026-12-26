import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  type ScryptOptions,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify<string, Buffer, number, ScryptOptions, Buffer>(scryptCallback);

const KEY_LENGTH = 32;
// OWASP parameters for scrypt with 32 MB of memory.
const COST: ScryptOptions = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

/** Sessions and links: random enough that a plain hash is safe to store. */
export const newToken = () => randomBytes(32).toString('base64url');
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEY_LENGTH, COST);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

/** Without a stored hash it does the same work, so the time does not reveal who has an account. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [, salt = '', key = ''] = stored?.split('$') ?? [];
  const expected = stored ? Buffer.from(key, 'base64') : randomBytes(KEY_LENGTH);
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), KEY_LENGTH, COST);
  return timingSafeEqual(actual, expected) && stored !== null;
}
