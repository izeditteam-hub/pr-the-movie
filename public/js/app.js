import { analyze } from './analyze.js';
import { buildTrailer, STYLES } from './trailer.js';
import { scheduleScore } from './audio.js';
import { T, pickLang } from './i18n.js';
import { DEMO_WORKOUTS, DEMO_TEMPLATES, DEMO_NAME } from './demo-data.js';

const lang = pickLang();
const L = T[lang];
document.documentElement.lang = lang;
document.querySelectorAll('[data-i18n]').forEach(el => { const v = L[el.dataset.i18n]; if (typeof v === 'string') el.textContent = v; });

const $ = id => document.getElementById(id);
const canvas = $('film');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

let film = null;      // current trailer
let playing = null;   // { ac, t0, raf }
let isDemo = false;
let style = STYLES.includes(params.get('style')) ? params.get('style') : 'epic';
let lastLoad = null;

function status(msg) { $('status').textContent = msg || ''; }

async function fontsReady() {
  const specs = ['300 40px Oswald', '400 40px Oswald', '700 40px Oswald', '600 40px "Cormorant Garamond"', '500 40px "Cormorant Garamond"'];
  await Promise.all(specs.flatMap(s => [document.fonts.load(s, 'Aa'), document.fonts.load(s, 'Яя')])).catch(() => {});
}

function load(workouts, templates, name, demo, photo = null) {
  isDemo = demo;
  lastLoad = [workouts, templates, name, demo, photo];
  const a = analyze(workouts, templates, { name });
  if (!a.workouts) { status(L.noData); return null; }
  film = buildTrailer(a, { lang, demo, workouts, photo, style });
  film.analysis = a;
  film.draw(ctx, params.has('t') ? Number(params.get('t')) : 20.6); // poster frame: the BRAAAM
  $('play').hidden = false;
  $('record').hidden = false;
  status('');
  return film;
}

function stop() {
  if (!playing) return;
  cancelAnimationFrame(playing.raf);
  playing.ac.close().catch(() => {});
  playing = null;
  $('play').hidden = false;
}

function play({ record = false } = {}) {
  if (!film) return;
  stop();
  const ac = new AudioContext();
  const dest = record ? ac.createMediaStreamDestination() : null;
  const out = ac.createGain();
  out.connect(ac.destination);
  if (dest) out.connect(dest);
  const t0 = ac.currentTime + 0.15;
  scheduleScore(ac, out, film.cues, t0, style);
  $('play').hidden = true;

  let rec = null; const chunks = [];
  if (record) {
    const stream = canvas.captureStream(30);
    dest.stream.getAudioTracks().forEach(tr => stream.addTrack(tr));
    const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
    const mimeType = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
    rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 12_000_000 });
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => finishRecording(new Blob(chunks, { type: rec.mimeType || 'video/webm' }));
    rec.start(250);
    $('record').disabled = true; $('record').textContent = L.recording;
  }

  const frame = () => {
    const t = ac.currentTime - t0;
    film.draw(ctx, Math.max(0, t));
    if (t < film.duration + 0.1) playing.raf = requestAnimationFrame(frame);
    else { if (rec && rec.state !== 'inactive') rec.stop(); stop(); }
  };
  playing = { ac, t0, raf: requestAnimationFrame(frame) };
}

function finishRecording(blob) {
  $('record').disabled = false; $('record').textContent = L.record;
  const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
  const file = new File([blob], `pr-the-movie.${ext}`, { type: blob.type });
  const url = URL.createObjectURL(blob);
  const dl = $('download');
  dl.href = url; dl.download = file.name; dl.hidden = false;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    const sh = $('share');
    sh.hidden = false;
    sh.onclick = () => navigator.share({ files: [file], title: film.meta.title }).catch(() => {});
  }
}

async function startDemo() {
  await fontsReady();
  load(DEMO_WORKOUTS, DEMO_TEMPLATES, DEMO_NAME, true);
}

async function startReal() {
  status(L.loading);
  const r = await fetch('/api/data', { credentials: 'same-origin' });
  if (!r.ok) { status(r.status === 401 ? '' : `Hevy: ${r.status}`); return false; }
  const data = await r.json();
  await fontsReady();
  let photo = null;
  if (data.photo) {
    photo = new Image();
    photo.src = data.photo;
    try { await photo.decode(); } catch { photo = null; }
  }
  $('who').textContent = data.username ? `@${data.username}` : '';
  $('logout').hidden = false;
  $('connect').hidden = true;
  return !!load(data.workouts, data.templates, data.username, false, photo);
}

document.querySelectorAll('[data-style]').forEach(b => {
  b.setAttribute('aria-pressed', String(b.dataset.style === style));
  b.onclick = () => {
    style = b.dataset.style;
    document.querySelectorAll('[data-style]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    stop();
    if (lastLoad) load(...lastLoad);
  };
});
$('play').onclick = () => play();
$('record').onclick = () => play({ record: true });
$('demo').onclick = () => { stop(); startDemo(); };

// Frame export hook used by scripts/render.mjs (headless). Not used by visitors.
window.__prMovie = {
  async ready() { await fontsReady(); return true; },
  async demo(photoUrl, st) {
    await fontsReady();
    if (st) style = st;
    let photo = null;
    if (photoUrl) { photo = new Image(); photo.src = photoUrl; await photo.decode(); }
    load(DEMO_WORKOUTS, DEMO_TEMPLATES, DEMO_NAME, true, photo);
    return { duration: film.duration, cues: film.cues, style };
  },
  frame(t) { film.draw(ctx, t); return true; },
};

(async () => {
  await fontsReady();
  if (params.get('demo') === '1') return startDemo();
  let me = null;
  try { const r = await fetch('/api/me'); if (r.ok) me = await r.json(); } catch { /* static hosting: demo only */ }
  if (me && me.connected) { if (await startReal()) return; }
  if (!me) $('connect').hidden = true;
  startDemo();
})();
