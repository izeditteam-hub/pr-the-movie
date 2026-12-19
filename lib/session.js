// Session = the user's Hevy tokens, encrypted (AES-256-GCM) inside an httpOnly cookie.
// Nothing is stored on the server: no database, no logs of training data.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const COOKIE = 'prm';
// SESSION_SECRET if set; otherwise a key derived from the OAuth client secret, so a deploy needs
// only the two values from the Hevy developer portal.
const key = () => {
  const s = process.env.SESSION_SECRET;
  if (s && s.length >= 32) return createHash('sha256').update(s).digest();
  const c = process.env.HEVY_CLIENT_SECRET;
  if (!c) throw new Error('HEVY_CLIENT_SECRET is not set');
  return createHash('sha256').update(`pr-the-movie/session/${c}`).digest();
};

export function seal(obj) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

export function unseal(token) {
  try {
    const raw = Buffer.from(token, 'base64url');
    const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}

export function parseCookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export function getSession(req) {
  const c = parseCookies(req)[COOKIE];
  return c ? unseal(c) : null;
}

export function setSession(res, data) { appendCookie(res, cookie(COOKIE, seal(data), 60 * 60 * 24 * 30)); }
export function clearSession(res) { appendCookie(res, cookie(COOKIE, '', 0)); }

export function appendCookie(res, value) {
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, value) : value);
}
export { cookie };
