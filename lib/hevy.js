// Minimal Hevy API client: OAuth token exchange/refresh and the read calls the trailer needs.
import { setSession } from './session.js';

export const AUTHORIZE_URL = 'https://hevy.com/oauth/authorize';
export const TOKEN_URL = 'https://hevy.com/api/token';
export const API = 'https://api.hevyapp.com';

// APP_URL if set; on Vercel the production domain is known automatically.
export function appUrl() {
  const u = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  if (!u) throw new Error('APP_URL is not set');
  return u.replace(/\/$/, '');
}
export const redirectUri = () => `${appUrl()}/api/auth/callback`;

export async function tokenRequest(params) {
  const body = new URLSearchParams({ ...params, client_id: process.env.HEVY_CLIENT_ID, client_secret: process.env.HEVY_CLIENT_SECRET });
  const r = await fetch(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
  if (!r.ok) throw Object.assign(new Error(`token endpoint ${r.status}`), { status: r.status });
  return r.json();
}

export function sessionFromToken(tok, prev = {}) {
  return {
    access_token: tok.access_token,
    refresh_token: tok.refresh_token,
    expires_at: Date.now() + (tok.expires_in || 3600) * 1000,
    user_id: tok.user_id || prev.user_id,
    username: tok.username || prev.username,
  };
}

// Refresh tokens are single use: save the new pair in the same response.
export async function ensureFresh(sess, res) {
  if (sess.expires_at - Date.now() > 60_000) return sess;
  const tok = await tokenRequest({ grant_type: 'refresh_token', refresh_token: sess.refresh_token });
  const next = sessionFromToken(tok, sess);
  setSession(res, next);
  return next;
}

export async function apiGet(sess, path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${sess.access_token}`, accept: 'application/json' } });
    if (r.status === 429) { await new Promise(ok => setTimeout(ok, 1500 * (attempt + 1))); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error(`Hevy API ${r.status} on ${path.split('?')[0]}`), { status: r.status });
    return r.json();
  }
  throw Object.assign(new Error('Hevy API rate limit'), { status: 429 });
}
