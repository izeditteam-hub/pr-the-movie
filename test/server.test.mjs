import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SESSION_SECRET = 'x'.repeat(40);
process.env.APP_URL = 'https://example.test';
process.env.HEVY_CLIENT_ID = 'cid';
process.env.HEVY_CLIENT_SECRET = 'secret';

const { seal, unseal } = await import('../lib/session.js');
const data = (await import('../api/data.js')).default;
const start = (await import('../api/auth/start.js')).default;
const callback = (await import('../api/auth/callback.js')).default;

function mockRes() {
  const h = {}; return { statusCode: 200, headers: h, body: '',
    setHeader(k, v) { h[k.toLowerCase()] = v; }, getHeader(k) { return h[k.toLowerCase()]; },
    end(b = '') { this.body = b; this.done = true; } };
}

test('session key falls back to the client secret', async () => {
  const saved = process.env.SESSION_SECRET; delete process.env.SESSION_SECRET;
  const t = seal({ b: 2 }); assert.deepEqual(unseal(t), { b: 2 });
  process.env.SESSION_SECRET = saved;
  assert.equal(unseal(t), null); // different key
});

test('session round trip and tamper check', () => {
  const t = seal({ a: 1 });
  assert.deepEqual(unseal(t), { a: 1 });
  assert.equal(unseal(t.slice(0, -2) + 'AA'), null);
});

test('start redirects to Hevy with state cookie', () => {
  const res = mockRes(); start({ headers: {} }, res);
  assert.equal(res.statusCode, 302);
  const loc = new URL(res.headers.location);
  assert.equal(loc.origin + loc.pathname, 'https://hevy.com/oauth/authorize');
  assert.equal(loc.searchParams.get('redirect_uri'), 'https://example.test/api/auth/callback');
  assert.match(String(res.headers['set-cookie']), /prm_state=/);
});

test('start explains a missing configuration', () => {
  const id = process.env.HEVY_CLIENT_ID; delete process.env.HEVY_CLIENT_ID;
  const res = mockRes(); start({ headers: {} }, res);
  process.env.HEVY_CLIENT_ID = id;
  assert.equal(res.statusCode, 503);
  assert.match(res.body, /HEVY_CLIENT_ID/);
});

test('callback rejects wrong state', async () => {
  const res = mockRes();
  await callback({ url: '/api/auth/callback?code=c&state=bad', headers: { cookie: 'prm_state=good' } }, res);
  assert.match(res.headers.location, /error=state/);
});

test('callback exchanges code and sets session', async () => {
  global.fetch = async (url, opts) => {
    assert.equal(url, 'https://hevy.com/api/token');
    assert.match(String(opts.body), /grant_type=authorization_code/);
    return { ok: true, json: async () => ({ access_token: 'A', refresh_token: 'R', expires_in: 3600, user_id: 'u', username: 'jane' }) };
  };
  const res = mockRes();
  await callback({ url: '/api/auth/callback?code=c&state=s', headers: { cookie: 'prm_state=s' } }, res);
  assert.equal(res.headers.location, 'https://example.test/');
  assert.match(String(res.headers['set-cookie']), /prm=/);
});

test('data returns workouts and muscle groups', async () => {
  const calls = [];
  global.fetch = async (url, opts) => {
    calls.push(url);
    assert.equal(opts.headers.authorization, 'Bearer A');
    if (url.includes('/v1/workouts')) return { ok: true, status: 200, json: async () => ({ page: 1, page_count: 1, workouts: [{ id: 'w', title: 'A', start_time: '2026-01-01T10:00:00Z', end_time: '2026-01-01T11:00:00Z', exercises: [{ exercise_template_id: 'T1', title: 'Bench Press (Barbell)', notes: 'private', sets: [{ type: 'normal', weight_kg: 50, reps: 5 }] }] }] }) };
    if (url.includes('/v1/exercise_templates/T1')) return { ok: true, status: 200, json: async () => ({ id: 'T1', primary_muscle_group: 'chest' }) };
    return { ok: false, status: 500 };
  };
  const cookie = 'prm=' + seal({ access_token: 'A', refresh_token: 'R', expires_at: Date.now() + 3600e3, username: 'jane' });
  const res = mockRes();
  await data({ headers: { cookie } }, res);
  const body = JSON.parse(res.body);
  assert.equal(body.username, 'jane');
  assert.equal(body.workouts.length, 1);
  assert.equal(body.workouts[0].exercises[0].notes, undefined);
  assert.deepEqual(body.templates, { T1: { primary_muscle_group: 'chest' } });
});

test('data without session is 401', async () => {
  const res = mockRes(); await data({ headers: {} }, res);
  assert.equal(res.statusCode, 401);
});
