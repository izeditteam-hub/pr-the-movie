import { randomBytes } from 'node:crypto';
import { AUTHORIZE_URL, redirectUri } from '../../lib/hevy.js';
import { appendCookie, cookie } from '../../lib/session.js';

export default function handler(req, res) {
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
