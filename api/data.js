// Reads the connected user's workouts and the muscle groups of the exercises in them,
// and returns them to that same user's browser. Nothing is stored.
import { getSession, clearSession } from '../lib/session.js';
import { ensureFresh, apiGet } from '../lib/hevy.js';
import { latestPhoto } from '../public/js/analyze.js';

const MAX_PAGES = 30; // 10 workouts per page -> up to the last 300 workouts

function slim(w) {
  return {
    id: w.id, title: w.title, start_time: w.start_time, end_time: w.end_time,
    media: (w.media || []).filter(m => m && (typeof m === 'string' || m.url)).map(m => (typeof m === 'string' ? { type: 'image', url: m } : { type: m.type || 'image', url: m.url })),
    exercises: (w.exercises || []).map(e => ({
      exercise_template_id: e.exercise_template_id, title: e.title,
      sets: (e.sets || []).map(s => ({ type: s.type, weight_kg: s.weight_kg, reps: s.reps, rpe: s.rpe, distance_meters: s.distance_meters, duration_seconds: s.duration_seconds })),
    })),
  };
}

async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

export default async function handler(req, res) {
  res.setHeader('content-type', 'application/json');
  res.setHeader('cache-control', 'no-store');
  let sess = getSession(req);
  if (!sess) { res.statusCode = 401; return res.end('{"error":"not connected"}'); }
  try {
    sess = await ensureFresh(sess, res);
    const workouts = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      const r = await apiGet(sess, `/v1/workouts?page=${page}&pageSize=10`);
      if (!r || !r.workouts?.length) break;
      workouts.push(...r.workouts.map(slim));
      if (page >= (r.page_count || 1)) break;
    }
    const ids = [...new Set(workouts.flatMap(w => w.exercises.map(e => e.exercise_template_id)).filter(Boolean))];
    const templates = {};
    await pool(ids, 5, async id => {
      const t = await apiGet(sess, `/v1/exercise_templates/${encodeURIComponent(id)}`).catch(() => null);
      if (t) templates[id] = { primary_muscle_group: t.primary_muscle_group || null };
    });
    // The newest workout photo, inlined so the browser can draw it on the canvas and still record it.
    let photo = null;
    const p = latestPhoto([...workouts].sort((a, b) => new Date(a.start_time) - new Date(b.start_time)));
    if (p) {
      try {
        const r = await fetch(p.url);
        const type = r.headers.get('content-type') || '';
        const len = Number(r.headers.get('content-length') || 0);
        if (r.ok && type.startsWith('image/') && len < 6e6) {
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length < 6e6) photo = `data:${type};base64,${buf.toString('base64')}`;
        }
      } catch { photo = null; }
    }
    res.end(JSON.stringify({ username: sess.username || null, workouts, templates, photo }));
  } catch (e) {
    if (e.status === 400 || e.status === 401) { clearSession(res); res.statusCode = 401; return res.end('{"error":"reconnect"}'); }
    console.error('data failed', e.status || '', e.message);
    res.statusCode = 502;
    res.end('{"error":"hevy unavailable"}');
  }
}
