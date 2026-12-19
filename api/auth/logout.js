import { clearSession } from '../../lib/session.js';
import { appUrl } from '../../lib/hevy.js';

export default function handler(req, res) {
  clearSession(res);
  res.statusCode = 302;
  res.setHeader('Location', `${appUrl()}/`);
  res.end();
}
