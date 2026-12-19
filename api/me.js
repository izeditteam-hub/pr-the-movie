import { getSession } from '../lib/session.js';

export default function handler(req, res) {
  const s = getSession(req);
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(s ? { connected: true, username: s.username || null } : { connected: false }));
}
