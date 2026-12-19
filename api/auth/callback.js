import { tokenRequest, sessionFromToken, appUrl } from '../../lib/hevy.js';
import { parseCookies, setSession, appendCookie, cookie } from '../../lib/session.js';

export default async function handler(req, res) {
  const url = new URL(req.url, appUrl());
  const back = (q = '') => { res.statusCode = 302; res.setHeader('Location', `${appUrl()}/${q}`); res.end(); };
  appendCookie(res, cookie('prm_state', '', 0));
  if (url.searchParams.get('error')) return back('?declined=1');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state || state !== parseCookies(req).prm_state) return back('?error=state');
  try {
    const tok = await tokenRequest({ grant_type: 'authorization_code', code });
    setSession(res, sessionFromToken(tok));
    back();
  } catch (e) {
    console.error('oauth exchange failed', e.status || '');
    back('?error=exchange');
  }
}
