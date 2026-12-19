import { randomBytes } from 'node:crypto';
import { AUTHORIZE_URL, redirectUri } from '../../lib/hevy.js';
import { appendCookie, cookie } from '../../lib/session.js';

export default function handler(req, res) {
  if (!process.env.HEVY_CLIENT_ID || !process.env.HEVY_CLIENT_SECRET) {
    res.statusCode = 503;
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    return res.end('Hevy connection is not configured yet: HEVY_CLIENT_ID and HEVY_CLIENT_SECRET are missing on the server.');
  }
  const state = randomBytes(18).toString('base64url');
  appendCookie(res, cookie('prm_state', state, 600));
  const u = new URL(AUTHORIZE_URL);
  u.searchParams.set('client_id', process.env.HEVY_CLIENT_ID);
  u.searchParams.set('redirect_uri', redirectUri());
  u.searchParams.set('state', state);
  res.statusCode = 302;
  res.setHeader('Location', u.toString());
  res.end();
}
