// Trailer renderer. Deterministic: draw(ctx, t) paints the frame at time t (seconds).
// The same function drives live playback, MP4 recording and frame export.
import { T, GROUPS } from './i18n.js';
import { fmtNumber, toRoman } from './analyze.js';

export const W = 1080;
export const H = 1920;
const BAR = 150; // letterbox bars
const SAFE = W * 0.82; // text stays inside this width, also at its biggest scale

const TITLE = '"Oswald", "Arial Narrow", sans-serif';
const SERIF = '"Cormorant Garamond", Georgia, serif';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => 1 - Math.pow(1 - clamp(x), 3);
const env = (t, a, b, fin = 0.25, fout = 0.25) => {
  if (t < a || t > b) return 0;
  return Math.min(clamp((t - a) / fin), clamp((b - t) / fout));
};

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
}

function makeGrain(n = 4) {
  const frames = [];
  for (let i = 0; i < n; i++) {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(270, 480) : Object.assign(document.createElement('canvas'), { width: 270, height: 480 });
    const g = c.getContext('2d');
    const img = g.createImageData(270, 480);
    const r = rng(1234 + i * 77);
    for (let p = 0; p < img.data.length; p += 4) {
      const v = Math.floor(r() * 255);
      img.data[p] = img.data[p + 1] = img.data[p + 2] = v;
      img.data[p + 3] = 22;
    }
    g.putImageData(img, 0, 0);
    frames.push(c);
  }
  return frames;
}

// Fits text into maxW, letter spacing included (spacing is a fraction of the font size).
function fit(ctx, text, maxW, size, weight = 700, family = TITLE, min = 24, spacing = null) {
  let s = size;
  const apply = () => {
    ctx.font = `${weight} ${s}px ${family}`;
    if (spacing != null && 'letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(s * spacing)}px`;
  };
  apply();
  while (ctx.measureText(text).width > maxW && s > min) { s -= 2; apply(); }
  return s;
}

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = []; let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (ctx.measureText(next).width > maxW && cur) { lines.push(cur); cur = w; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

function metal(ctx, y, size, tint = 'steel') {
  const g = ctx.createLinearGradient(0, y - size * 0.8, 0, y + size * 0.2);
  if (tint === 'white') return '#f2f2f2';
  if (tint === 'sunset') {
    g.addColorStop(0, '#9ff6ff'); g.addColorStop(0.45, '#ffffff'); g.addColorStop(0.52, '#ff5fd2'); g.addColorStop(1, '#ffb347');
    return g;
  }
  if (tint === 'gold') {
    g.addColorStop(0, '#fff6dc'); g.addColorStop(0.45, '#f1c76e'); g.addColorStop(0.55, '#9c6b22'); g.addColorStop(1, '#ffe3a0');
  } else if (tint === 'blood') {
    g.addColorStop(0, '#ffd2c8'); g.addColorStop(0.5, '#ff3b2f'); g.addColorStop(1, '#7a0c06');
  } else {
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.48, '#dfe5ea'); g.addColorStop(0.55, '#7f8b96'); g.addColorStop(1, '#f2f5f7');
  }
  return g;
}

function textLine(ctx, text, { y, size, alpha = 1, tint = 'steel', glow = 'rgba(120,210,255,0.55)', weight = 700, family = TITLE, spacing = 0.06, maxW = SAFE, scale = 1, peak = null, x = W / 2, chroma = 0 }) {
  if (alpha <= 0 || !text) return size;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  // size is fixed by the largest scale the line reaches, so it never jumps or touches the edges
  const top = Math.max(1, peak ?? scale);
  const s = fit(ctx, text, (maxW - chroma * 2) / top, size, weight, family, 24, spacing);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (chroma) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,40,40,0.6)'; ctx.fillText(text, -chroma, 0);
    ctx.fillStyle = 'rgba(40,200,255,0.6)'; ctx.fillText(text, chroma, 0);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.shadowColor = glow; ctx.shadowBlur = s * 0.45;
  ctx.fillStyle = metal(ctx, 0, s, tint);
  ctx.fillText(text, 0, 0);
  ctx.restore();
  return s;
}

function smallCaps(ctx, text, y, size, alpha, color = 'rgba(235,240,245,0.85)', family = TITLE, weight = 300) {
  if (alpha <= 0 || !text) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  fit(ctx, text, SAFE, size, weight, family, 18, 0.18);
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, y);
  ctx.restore();
}

function setLabel(set, L) {
  if (set.weight_kg && set.reps) return `${fmtNumber(set.weight_kg, L === T.ru ? 'ru' : 'en')} ${L.kg} × ${set.reps}`;
  if (set.reps) return `× ${set.reps} ${L.reps}`;
  if (set.distance_meters) return `${fmtNumber(set.distance_meters)} ${L.m}`;
  if (set.duration_seconds) return `${set.duration_seconds} ${L.sec}`;
  return '';
}

function duration(sec, lang) {
  const m = Math.round(sec / 60);
  if (m < 120) return lang === 'ru' ? `${m} МИН` : `${m} MINUTES`;
  return lang === 'ru' ? `${Math.round(m / 60)} Ч` : `${Math.round(m / 60)} HOURS`;
}

/**
 * Build a trailer from analysis output.
 * Story: studio, the world (everyone starts on Monday, one person just does it), the journey
 * (week by week), the nemesis, silence, the breakthrough (biggest progress), the sequel hook
 * (the muscle that never came), title, credits.
 * @returns {{duration:number, cues:Array, draw:(ctx,t)=>void, meta:Object}}
 */
export const STYLES = ['epic', 'arthouse', 'vhs'];

export function buildTrailer(a, { lang = 'en', demo = false, workouts = [], photo = null, style = 'epic' } = {}) {
  if (!STYLES.includes(style)) style = 'epic';
  const ART = style === 'arthouse', VHS = style === 'vhs';
  const L = T[lang] || T.en;
  const G = GROUPS[lang] || GROUPS.en;
  const grain = makeGrain();
  const cues = [];
  const cue = (t, kind, extra = {}) => cues.push({ t, kind, ...extra });
  const loc = lang === 'ru' ? 'ru-RU' : 'en-US';
  const dateStr = d => new Date(d).toLocaleDateString(loc, { day: 'numeric', month: 'long', year: 'numeric' }).replace(/\s*г\.$/, '').toUpperCase();

  // ---------- timeline ----------
  const wk = a.week;
  const twoWeeks = !!(wk && wk.prev && wk.prev.workouts);
  const S = {
    studio: [0, 3.0],
    open: [3.0, 7.6],
    week1: twoWeeks ? [7.6, 9.6] : null,
    week2: twoWeeks ? [9.6, 11.8] : [7.6, 11.8],
    montage: [11.8, 14.6],
    enemy: [14.6, 18.6],
    silence: [18.6, 19.4],
    pr: [19.4, 23.4],
    hook: [23.4, 27.0],
    title: [27.0, 31.0],
    credits: [31.0, 38.0],
  };
  const duration = 38.0;
  const name = a.name || (demo ? 'DEMO' : 'IRON');

  // ---------- copy ----------
  const since = a.firstDate ? L.sinceDate(dateStr(a.firstDate)) : '';
  const historyShort = wk && wk.historyDays <= 14;
  const wLabel1 = historyShort ? L.weekN(1) : L.lastWeek;
  const wLabel2 = twoWeeks ? (historyShort ? L.weekN(2) : L.thisWeek) : L.thisWeek;
  const kgLine = v => (v > 0 ? L.wLifted(fmtNumber(v, lang)) : '');
  let week2Final = '';
  if (wk) {
    week2Final = twoWeeks && wk.deltaVolumePct > 0 ? L.vsPrev(wk.deltaVolumePct)
      : wk.newBests > 0 ? L.wBests(wk.newBests)
      : wk.firstWeek ? L.wFirst
      : wk.top ? L.wTop(fmtNumber(wk.top.weight_kg, lang), wk.top.reps) : '';
  }

  // montage: real sets, chronological, sampled
  const flashes = [];
  for (const w of workouts) for (const e of w.exercises || []) for (const s of e.sets || []) {
    if (s.type === 'warmup') continue;
    const label = setLabel(s, L);
    if (label) flashes.push({ title: (e.title || '').replace(/\s*\([^)]*\)\s*$/, '').toUpperCase(), label });
  }
  const maxFlashes = 10;
  const step = Math.max(1, Math.floor(flashes.length / maxFlashes));
  const picked = flashes.filter((_, i) => i % step === 0).slice(-maxFlashes);
  const mt = [];
  {
    let t = S.montage[0];
    const n = Math.max(1, picked.length);
    const total = S.montage[1] - S.montage[0];
    const weights = Array.from({ length: n }, (_, i) => 1.6 - (i / n) * 1.1);
    const sum = weights.reduce((x, y) => x + y, 0);
    for (let i = 0; i < n; i++) { const d = (weights[i] / sum) * total; mt.push([t, t + d]); cue(t, 'tick', { i, n }); t += d; }
  }

  const nem = a.nemesis;
  const nemName = nem ? nem.main.toUpperCase() : '';
  const nemSteps = nem && nem.dropReps && nem.dropReps.length > 1 ? nem.dropReps.slice(0, 5) : null;
  const nemLine = !nem ? '' : nemSteps ? null : nem.reason === 'hard' ? L.nemesisHard(nem.hardSets) : L.nemesisLead;

  const h = a.hero;
  const neg = a.neglected;
  const negName = neg ? (G[neg.group] || neg.group) : '';
  const title = (a.title || 'IRON').toUpperCase();
  const subtitle = L.subtitles[a.trend] || L.subtitles.origins;

  const castLines = [];
  if (a.lead) castLines.push({ k: L.starring, v: a.lead.main.toUpperCase() });
  const others = (a.cast || []).filter(c => !nem || c.id !== nem.id).slice(0, 3).map(c => c.main.toUpperCase());
  if (others.length) castLines.push({ k: L.with, v: others.join('   ') });
  if (a.stuntDouble && (!nem || a.stuntDouble.id !== nem.id)) castLines.push({ k: '', v: `${a.stuntDouble.main.toUpperCase()} ${L.asStunt}` });
  if (nem) castLines.push({ k: L.andNemesis, v: `${nemName} ${L.asNemesis}` });

  // ---------- sound ----------
  cue(0.1, 'boom');
  cue(0, 'drone', { until: 18.6 });
  cue(3.2, 'hit'); cue(5.2, 'boom'); cue(5.9, 'hit');
  if (S.week1) { cue(S.week1[0], 'boom'); cue(S.week1[0] + 0.7, 'hit'); }
  cue(S.week2[0], 'boom'); cue(S.week2[0] + 0.7, 'hit'); cue(S.week2[0] + 1.3, 'hit');
  cue(14.65, 'boom'); cue(16.5, 'hit');
  if (nemSteps) nemSteps.forEach((_, i) => cue(17.1 + i * 0.35, 'hit'));
  cue(16.4, 'riser', { until: 18.6 });
  cue(19.4, 'braam');
  cue(23.5, 'hit'); cue(25.0, 'boom');
  cue(27.0, 'braam', { soft: true });
  cue(27.0, 'pad', { until: duration });
  cue(31.0, 'hit');

  // ---------- style-aware text ----------
  // Epic: chrome and gold with glow. Arthouse: small white serif, lowercase, no tricks.
  // VHS: sunset chrome, skewed, permanent colour bleed.
  function TL(ctx, text, o) {
    if (!text) return o.size;
    if (ART) {
      return textLine(ctx, String(text).toLowerCase(), { ...o, size: Math.round(o.size * 0.5), family: SERIF, weight: 500, tint: 'white', glow: 'rgba(0,0,0,0)', chroma: 0, spacing: 0.03, scale: 1, peak: 1 });
    }
    if (VHS) {
      ctx.save();
      ctx.translate(W / 2, o.y); ctx.transform(1, 0, -0.18, 1, 0, 0); ctx.translate(-W / 2, -o.y);
      const r = textLine(ctx, text, { ...o, tint: 'sunset', glow: 'rgba(255,40,200,0.75)', chroma: Math.max(o.chroma || 0, 5), maxW: SAFE * 0.92 });
      ctx.restore();
      return r;
    }
    return textLine(ctx, text, o);
  }
  function SC(ctx, text, y, size, alpha, color, family, weight) {
    if (!text) return;
    if (ART) return smallCaps(ctx, String(text).toLowerCase(), y, Math.round(size * 0.8), alpha, 'rgba(235,235,235,0.75)', SERIF, 500);
    if (VHS) return smallCaps(ctx, text, y, size, alpha, 'rgba(120,240,255,0.95)', TITLE, 400);
    return smallCaps(ctx, text, y, size, alpha, color, family, weight);
  }

  // ---------- painting helpers ----------
  function background(ctx, t, hue = 'teal', intensity = 1) {
    if (ART) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); return; }
    if (VHS) return synthwave(ctx, t, hue, intensity);
    ctx.fillStyle = '#030405';
    ctx.fillRect(0, 0, W, H);
    const cx = W * (0.5 + 0.25 * Math.sin(t * 0.35));
    const cy = H * (0.42 + 0.06 * Math.cos(t * 0.27));
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, H * 0.75);
    const c = hue === 'red' ? '120,18,10' : hue === 'gold' ? '120,80,20' : '16,70,90';
    g.addColorStop(0, `rgba(${c},${0.55 * intensity})`);
    g.addColorStop(0.5, `rgba(${c},${0.12 * intensity})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createLinearGradient(0, H, 0, H * 0.55);
    g2.addColorStop(0, `rgba(255,120,40,${0.18 * intensity})`);
    g2.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
  }

  function dust(ctx, t, n = 40, alpha = 0.5) {
    if (ART || VHS) return;
    const r = rng(99);
    ctx.save();
    for (let i = 0; i < n; i++) {
      const x0 = r() * W, y0 = r() * H, sp = 8 + r() * 30, sz = 1 + r() * 3;
      const x = (x0 + Math.sin(t * 0.3 + i) * 30) % W;
      const y = (y0 - t * sp + H * 10) % H;
      ctx.globalAlpha = alpha * (0.3 + 0.7 * r());
      ctx.fillStyle = '#ffe9c8';
      ctx.beginPath(); ctx.arc(x, y, sz, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function flare(ctx, y, strength) {
    if (strength <= 0 || ART) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(60,170,255,0)');
    g.addColorStop(0.5, VHS ? `rgba(255,80,220,${0.8 * strength})` : `rgba(120,210,255,${0.75 * strength})`);
    g.addColorStop(1, 'rgba(60,170,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 3, W, 6);
    ctx.globalAlpha = 0.35 * strength;
    ctx.fillRect(0, y - 18, W, 36);
    ctx.restore();
  }

  function flash(ctx, t, at, len = 0.18, color = '255,255,255') {
    const k = 1 - clamp((t - at) / len);
    if (t < at || k <= 0 || ART) return;
    if (VHS) color = '255,60,200';
    ctx.fillStyle = `rgba(${color},${0.85 * k * k})`;
    ctx.fillRect(0, 0, W, H);
  }

  function drawPhoto(ctx, t, t0, alpha) {
    if (!photo || alpha <= 0) return;
    const iw = photo.width || photo.naturalWidth, ih = photo.height || photo.naturalHeight;
    if (!iw || !ih) return;
    const k = Math.max(W / iw, H / ih) * (1.06 + (t - t0) * 0.02);
    const dw = iw * k, dh = ih * k;
    ctx.save();
    ctx.globalAlpha = alpha;
    if ('filter' in ctx) ctx.filter = ART ? 'grayscale(1) contrast(1.1) brightness(0.45)' : VHS ? 'saturate(1.6) contrast(1.2) brightness(0.5) hue-rotate(-20deg)' : 'grayscale(0.35) contrast(1.25) brightness(0.55)';
    ctx.drawImage(photo, (W - dw) / 2, (H - dh) / 2, dw, dh);
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'soft-light';
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (ART) { g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0)'); }
    else if (VHS) { g.addColorStop(0, 'rgba(60,0,160,0.9)'); g.addColorStop(1, 'rgba(255,40,160,0.8)'); }
    else { g.addColorStop(0, 'rgba(0,120,150,0.85)'); g.addColorStop(1, 'rgba(255,120,30,0.75)'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
    const v = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0.15)'); v.addColorStop(0.5, 'rgba(0,0,0,0.55)'); v.addColorStop(1, 'rgba(0,0,0,0.2)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  let _sweep = null;
  const sweepCanvas = () => _sweep || (_sweep = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, 400) : Object.assign(document.createElement('canvas'), { width: W, height: 400 }));

  function synthwave(ctx, t, hue, intensity) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    const top = hue === 'red' ? '#2a0010' : hue === 'gold' ? '#2a0a24' : '#0b0425';
    sky.addColorStop(0, top); sky.addColorStop(0.55, '#3a0b4a'); sky.addColorStop(0.62, '#ff3d8a'); sky.addColorStop(0.64, '#120320'); sky.addColorStop(1, '#05010c');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // sun with stripes
    const sy = H * 0.58, r = 260;
    const sg = ctx.createLinearGradient(0, sy - r, 0, sy + r);
    sg.addColorStop(0, '#ffe66b'); sg.addColorStop(1, '#ff2a8a');
    ctx.save();
    ctx.globalAlpha = 0.55 * intensity;
    ctx.beginPath(); ctx.arc(W / 2, sy, r, Math.PI, 0); ctx.fillStyle = sg; ctx.fill();
    ctx.fillStyle = '#3a0b4a';
    for (let i = 0; i < 6; i++) ctx.fillRect(W / 2 - r, sy - 40 - i * 34, 2 * r, 6 + i);
    ctx.restore();
    // perspective grid
    ctx.save();
    ctx.strokeStyle = 'rgba(255,60,200,0.55)'; ctx.lineWidth = 2;
    const hz = H * 0.63;
    for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 40, hz); ctx.lineTo(W / 2 + i * 260, H); ctx.stroke(); }
    const off = (t * 0.6) % 1;
    for (let k = 0; k < 14; k++) { const p = (k + off) / 14; const y = hz + (H - hz) * p * p; ctx.globalAlpha = p; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();
    // darken the text zone
    ctx.fillStyle = 'rgba(5,0,15,0.35)'; ctx.fillRect(0, H * 0.28, W, H * 0.42);
  }

  function vhsOverlay(ctx, t) {
    // scanlines
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < H; y += 6) ctx.fillRect(0, y, W, 2);
    // rolling tracking band
    const by = ((t * 260) % (H + 200)) - 100;
    const g = ctx.createLinearGradient(0, by - 50, 0, by + 50);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, by - 50, W, 100);
    // occasional glitch lines
    const r = rng(Math.floor(t * 12) + 7);
    for (let i = 0; i < 3; i++) if (r() > 0.6) { ctx.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`; ctx.fillRect(0, r() * H, W, 2 + r() * 6); }
    ctx.restore();
    // OSD
    ctx.save();
    ctx.font = `400 44px ${TITLE}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
    ctx.textAlign = 'left';
    ctx.fillText('PLAY ▶', 70, BAR + 80);
    ctx.textAlign = 'right';
    const s = Math.floor(t), mm = String(Math.floor(s / 60)).padStart(1, '0'), ss = String(s % 60).padStart(2, '0');
    ctx.fillText(`SP  0:${mm}:${ss}`, W - 70, BAR + 80);
    ctx.restore();
  }

  function overlay(ctx, t) {
    if (VHS) vhsOverlay(ctx, t);
    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(grain[Math.floor(t * 24) % grain.length], 0, 0, W, H);
    if (ART) ctx.drawImage(grain[(Math.floor(t * 24) + 2) % grain.length], 0, 0, W, H);
    ctx.restore();
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.72);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.75)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#000';
    const bar = ART ? BAR + 90 : BAR;
    ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
    if (demo) {
      ctx.save();
      ctx.font = `400 30px ${TITLE}`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = '6px';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff4b3a';
      ctx.fillText(L.demoBadge, W / 2, BAR - 52);
      ctx.restore();
    }
    ctx.save();
    ctx.font = `300 24px ${TITLE}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
    ctx.fillText('PR: THE MOVIE', W / 2, H - BAR + 60);
    ctx.restore();
  }

  const inS = (t, k) => S[k] && t >= S[k][0] && t < S[k][1];

  function draw(ctx, t) {
    ctx.save();
    const shake = t >= 19.4 && t < 20.6 ? (1 - (t - 19.4) / 1.2) * 22
      : t >= 25.0 && t < 25.5 ? (1 - (t - 25.0) / 0.5) * 12
      : t >= 27.0 && t < 27.6 ? (1 - (t - 27.0) / 0.6) * 10 : 0;
    if (shake && !ART) ctx.translate(Math.sin(t * 91) * shake, Math.cos(t * 77) * shake);

    if (inS(t, 'studio')) drawStudio(ctx, t);
    else if (inS(t, 'open')) drawOpen(ctx, t);
    else if (inS(t, 'week1')) drawWeekCard(ctx, t, S.week1, wLabel1, wk.prev, '', false);
    else if (inS(t, 'week2')) drawWeekCard(ctx, t, S.week2, wLabel2, wk, week2Final, true);
    else if (inS(t, 'montage')) drawMontage(ctx, t);
    else if (inS(t, 'enemy')) drawEnemy(ctx, t);
    else if (inS(t, 'silence')) { ctx.fillStyle = '#000'; ctx.fillRect(-40, -40, W + 80, H + 80); }
    else if (inS(t, 'pr')) drawPR(ctx, t);
    else if (inS(t, 'hook')) drawHook(ctx, t);
    else if (inS(t, 'title')) drawTitle(ctx, t);
    else drawCredits(ctx, t);

    ctx.restore();
    overlay(ctx, t);
    if (t > duration - 0.6) { ctx.fillStyle = `rgba(0,0,0,${clamp((t - (duration - 0.6)) / 0.6)})`; ctx.fillRect(0, 0, W, H); }
  }

  // 1. Studio logo, first, like in the cinema.
  function drawStudio(ctx, t) {
    background(ctx, t, 'gold', 0.8 * env(t, 0, 3.0, 0.6, 0.3));
    const lt = t - S.studio[0];
    const a = env(t, 0.15, S.studio[1] - 0.05, 0.5, 0.35);
    const s = TL(ctx, L.studio(name), { y: 930, size: 190, alpha: a, tint: 'gold', glow: 'rgba(255,190,90,0.6)', scale: 1 + lt * 0.015, peak: 1.05, spacing: 0.12 });
    SC(ctx, L.presents, 1030, 40, env(t, 0.6, S.studio[1] - 0.05, 0.4, 0.35));
    if (ART || VHS) return;
    const sx = -300 + (lt / 2.6) * (W + 600);
    const off = sweepCanvas();
    const o = off.getContext('2d');
    o.clearRect(0, 0, W, 400);
    o.font = `700 ${s}px ${TITLE}`;
    if ('letterSpacing' in o) o.letterSpacing = `${Math.round(s * 0.12)}px`;
    o.textAlign = 'center'; o.fillStyle = '#fff';
    o.fillText(L.studio(name), W / 2, 300);
    o.globalCompositeOperation = 'source-in';
    const g = o.createLinearGradient(sx - 110, 0, sx + 110, 0);
    g.addColorStop(0, 'rgba(255,248,225,0)'); g.addColorStop(0.5, 'rgba(255,248,225,0.85)'); g.addColorStop(1, 'rgba(255,248,225,0)');
    o.fillStyle = g; o.fillRect(0, 0, W, 400);
    o.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalAlpha = a;
    ctx.globalCompositeOperation = 'lighter';
    const sc = 1 + lt * 0.015;
    ctx.translate(W / 2, 930); ctx.scale(sc, sc); ctx.translate(-W / 2, -300);
    ctx.drawImage(off, 0, 0);
    ctx.restore();
  }

  // 2. The world, and the one person who simply does it.
  function drawOpen(ctx, t) {
    background(ctx, t, 'teal', 0.6 + 0.4 * ease((t - 3.0) / 4));
    drawPhoto(ctx, t, 3.0, photo ? 0.8 * env(t, 3.1, 7.6, 0.8, 0.2) : 0);
    dust(ctx, t, 50, 0.4);
    const push = 1 + (t - 3.0) * 0.012;
    const out = env(t, 3.2, 7.55, 0.35, 0.3);
    TL(ctx, L.inAWorld, { y: 640, size: 92, alpha: out, scale: push, peak: 1.06 });
    ctx.font = `700 64px ${TITLE}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    const lines = wrap(ctx, L.mondayWorld, SAFE / 1.06).slice(0, 3);
    lines.forEach((ln, i) => TL(ctx, ln, { y: 760 + i * 80, size: 64, alpha: env(t, 3.7 + i * 0.15, 7.55, 0.35, 0.3), scale: push, peak: 1.06 }));
    const y0 = 760 + lines.length * 80 + 70;
    TL(ctx, L.onePerson, { y: y0, size: 80, alpha: env(t, 5.2, 7.55, 0.3, 0.3), scale: push, peak: 1.06 });
    TL(ctx, L.crushing, { y: y0 + 140, size: 130, alpha: env(t, 5.9, 7.55, 0.25, 0.3), tint: 'gold', glow: 'rgba(255,170,60,0.6)', scale: push, peak: 1.06 });
    flare(ctx, y0 + 95, env(t, 5.9, 6.7, 0.05, 0.7));
    if (since) SC(ctx, since, y0 + 230, 36, env(t, 6.5, 7.55, 0.3, 0.3), 'rgba(160,220,255,0.85)');
  }

  // 3. The journey, week by week.
  function drawWeekCard(ctx, t, [t0, t1], label, st, finalLine, countUp) {
    background(ctx, t, 'gold', 0.7);
    drawPhoto(ctx, t, t0, photo ? 0.45 : 0);
    dust(ctx, t, 40, 0.35);
    const a = env(t, t0, t1 - 0.02, 0.12, 0.15);
    TL(ctx, label, { y: 700, size: 110, alpha: a, tint: 'steel', spacing: 0.1, scale: 1 + (t - t0) * 0.015, peak: 1.04 });
    if (!st) return;
    TL(ctx, L.wWorkouts(st.workouts), { y: 900, size: 96, alpha: env(t, t0 + 0.2, t1 - 0.02, 0.2, 0.15), peak: 1.0 });
    const at = t0 + 0.7;
    const v = countUp && t < at + 0.6 ? st.volume * ease((t - at) / 0.6) : st.volume;
    const kl = kgLine(v) || L.wReps(fmtNumber(st.reps, lang));
    TL(ctx, kl, { y: 1050, size: 120, alpha: env(t, at, t1 - 0.02, 0.15, 0.15), tint: 'gold', glow: 'rgba(255,170,60,0.6)' });
    const mins = Math.round(st.seconds / 60);
    SC(ctx, L.wSets(st.sets, L.hm(Math.floor(mins / 60), mins % 60)), 1150, 44, env(t, at + 0.2, t1 - 0.02, 0.2, 0.15), 'rgba(235,240,245,0.85)', TITLE, 400);
    if (finalLine) TL(ctx, finalLine, { y: 1290, size: 84, alpha: env(t, t0 + 1.3, t1 - 0.02, 0.15, 0.15), tint: 'gold', glow: 'rgba(255,170,60,0.7)', chroma: t < t0 + 1.5 ? 6 : 0 });
    flash(ctx, t, t0, 0.1);
  }

  function drawMontage(ctx, t) {
    const i = mt.findIndex(([x, y]) => t >= x && t < y);
    const k = i < 0 ? mt.length - 1 : i;
    const f = picked[k];
    background(ctx, t * 3, k % 3 === 0 ? 'gold' : 'teal', 0.9);
    if (!f) return;
    const lt = (t - mt[k][0]) / (mt[k][1] - mt[k][0]);
    const zoom = 1.08 - 0.08 * ease(lt);
    ctx.save();
    ctx.globalAlpha = ART ? 0 : 0.14;
    ctx.font = `700 420px ${TITLE}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText(String(k + 1).padStart(2, '0'), W / 2 + (k % 2 ? 180 : -180), 1460);
    ctx.restore();
    TL(ctx, f.title, { y: 880, size: 92, alpha: 1, scale: zoom, peak: 1.08, chroma: lt < 0.25 ? 6 : 0 });
    TL(ctx, f.label, { y: 1060, size: 150, alpha: 1, tint: 'gold', glow: 'rgba(255,160,60,0.65)', scale: zoom, peak: 1.08 });
    flash(ctx, t, mt[k][0], 0.08);
  }

  // 4. The nemesis: the exercise that takes the reps away.
  function drawEnemy(ctx, t) {
    background(ctx, t, 'red', 0.4 + 0.6 * ease((t - 16.4) / 2));
    dust(ctx, t, 30, 0.25);
    SC(ctx, L.enemyIntro, 960, 60, env(t, 14.7, 16.35, 0.4, 0.3), 'rgba(240,240,240,0.9)', TITLE, 400);
    const a = env(t, 16.5, 18.55, 0.12, 0.3);
    const sc = 1.25 - 0.25 * ease((t - 16.5) / 0.5);
    ctx.font = `700 170px ${TITLE}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '10px';
    const lines = wrap(ctx, nemName, SAFE / 1.25).slice(0, 3);
    const base = 860 - (lines.length - 1) * 80;
    lines.forEach((ln, i) => TL(ctx, ln, { y: base + i * 160, size: 170, alpha: a, tint: 'blood', glow: 'rgba(255,40,20,0.75)', scale: sc, peak: 1.25, chroma: t < 16.8 ? 8 : 0 }));
    const yLine = base + (lines.length - 1) * 160 + 190;
    if (nemSteps) {
      // reps falling set by set: 10… 9… 6.
      const shown = nemSteps.filter((_, i) => t >= 17.1 + i * 0.35);
      const text = shown.map((r, i) => (i === nemSteps.length - 1 ? `${r}.` : `${r}…`)).join('  ');
      TL(ctx, text, { y: yLine, size: 110, alpha: env(t, 17.1, 18.55, 0.05, 0.3), tint: 'steel', glow: 'rgba(255,60,40,0.6)' });
      SC(ctx, L.reps, yLine + 70, 34, env(t, 17.4, 18.55, 0.2, 0.3), 'rgba(255,200,190,0.8)', TITLE, 400);
    } else {
      SC(ctx, nemLine, yLine, 52, env(t, 17.4, 18.55, 0.15, 0.3), 'rgba(255,200,190,0.95)', TITLE, 400);
    }
    flash(ctx, t, 16.5, 0.15, '255,60,40');
  }

  // 6. The breakthrough: biggest progress.
  function drawPR(ctx, t) {
    background(ctx, t, 'gold', 1);
    flash(ctx, t, 19.4, 0.35);
    if (!h) return;
    const lt = t - S.pr[0];
    const sc = (1.6 - 0.6 * ease(lt / 0.35)) * (1 + 0.07 * clamp((lt - 0.35) / 3.4));
    const a1 = env(t, 19.4, 23.3, 0.02, 0.3);
    const fmtSet = st => (st.weight_kg ? `${fmtNumber(st.weight_kg, lang)} ${L.kg} × ${st.reps}` : `${st.reps}`);
    let big, sub;
    if (h.kind === 'heaviest') {
      const p = h.pr;
      if (p.kind === 'weight') { big = fmtNumber(p.value, lang); sub = `${L.kg}  ×  ${p.reps}`; }
      else if (p.kind === 'reps') { big = String(p.value); sub = L.reps; }
      else if (p.kind === 'meters') { big = fmtNumber(p.value, lang); sub = L.m; }
      else { big = String(p.value); sub = L.sec; }
    } else {
      big = `+${Math.max(1, Math.round(h.pct * 100))}%`;
      sub = h.to.weight_kg ? `${fmtSet(h.from)}  →  ${fmtSet(h.to)}` : `${h.from.reps}  →  ${h.to.reps} ${L.reps}`;
    }
    const label = h.kind === 'growth' ? L.heroGrowth : h.kind === 'growthInWeek' ? L.heroInWeek : L.heroHeaviest;
    SC(ctx, label, 700, 44, env(t, 19.6, 23.3, 0.25, 0.3), 'rgba(255,230,190,0.9)', TITLE, 400);
    TL(ctx, big, { y: 1030, size: 380, alpha: a1, tint: 'gold', glow: 'rgba(255,180,60,0.85)', scale: sc, peak: 1.6, chroma: lt < 0.3 ? 14 : 0, spacing: 0.02 });
    TL(ctx, sub, { y: 1180, size: h.kind === 'heaviest' ? 110 : 84, alpha: env(t, 19.7, 23.3, 0.2, 0.3), tint: 'steel' });
    SC(ctx, h.exercise.main.toUpperCase(), 1290, 56, env(t, 20.2, 23.3, 0.3, 0.3), 'rgba(255,230,190,0.95)', TITLE, 400);
    flare(ctx, 1030 - 140, env(t, 19.4, 21.2, 0.02, 1.6));
    dust(ctx, t, 80, 0.6 * a1);
  }

  // 7. The sequel hook: the muscle that never came.
  function drawHook(ctx, t) {
    background(ctx, t, 'teal', 0.5);
    ctx.font = `700 76px ${TITLE}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
    const intro = neg ? L.hookIntro : L.hookNone;
    const lines = wrap(ctx, intro, SAFE / 1.04).slice(0, 4);
    lines.forEach((ln, i) => TL(ctx, ln, { y: 760 + i * 95, size: 76, alpha: env(t, 23.5 + i * 0.12, 26.95, 0.3, 0.3), scale: 1 + (t - 23.5) * 0.01, peak: 1.04 }));
    if (!neg) return;
    const yBig = 760 + lines.length * 95 + 180;
    const sc = 1.3 - 0.3 * ease((t - 25.0) / 0.3);
    TL(ctx, negName.toUpperCase(), { y: yBig, size: 200, alpha: env(t, 25.0, 26.95, 0.03, 0.3), tint: 'steel', scale: sc, peak: 1.3, chroma: t < 25.25 ? 10 : 0, spacing: 0.08 });
    SC(ctx, L.hookDays(neg.days), yBig + 110, 40, env(t, 25.6, 26.95, 0.3, 0.3), 'rgba(160,220,255,0.85)');
    flash(ctx, t, 25.0, 0.12);
  }

  // 8. Title.
  function drawTitle(ctx, t) {
    background(ctx, t, 'teal', 0.9);
    flash(ctx, t, 27.0, 0.25);
    const a = env(t, 27.0, 30.9, 0.05, 0.3);
    ctx.font = `700 200px ${TITLE}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
    const lines = wrap(ctx, title, SAFE / 1.05).slice(0, 3);
    const base = 860 - (lines.length - 1) * 100;
    lines.forEach((ln, i) => TL(ctx, ln, { y: base + i * 190, size: 200, alpha: a, scale: 1.05 - 0.05 * ease((t - 27.0) / 3), peak: 1.05, spacing: 0.04 }));
    const after = base + (lines.length - 1) * 190;
    TL(ctx, `${L.part} ${toRoman(a.sequel || 1)}: ${subtitle}`, { y: after + 150, size: 76, alpha: env(t, 27.6, 30.9, 0.3, 0.3), tint: 'gold', glow: 'rgba(255,180,80,0.6)', family: SERIF, weight: 600 });
    SC(ctx, L.comingYourGym, after + 270, 38, env(t, 28.4, 30.9, 0.3, 0.3));
    flare(ctx, base - 70, env(t, 27.0, 28.2, 0.02, 1.0));
  }

  // 9. Credits.
  function drawCredits(ctx, t) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const al = env(t, 31.05, duration, 0.3, 0.6);
    ctx.save();
    ctx.globalAlpha = al;
    ctx.textAlign = 'center';
    let y = 560;
    ctx.fillStyle = '#e9edf0';
    if (ART) {
      // arthouse: quiet lowercase serif, generous air
      y = 640;
      for (const c of castLines) {
        if (c.k) { fit(ctx, c.k.toLowerCase(), SAFE, 30, 500, SERIF, 16, 0.08); ctx.fillStyle = 'rgba(235,235,235,0.55)'; ctx.fillText(c.k.toLowerCase(), W / 2, y); y += 50; }
        fit(ctx, c.v.toLowerCase(), SAFE, 46, 500, SERIF, 18, 0.03); ctx.fillStyle = 'rgba(240,240,240,0.9)'; ctx.fillText(c.v.toLowerCase(), W / 2, y); y += 90;
      }
    } else {
      ctx.save();
      if (VHS) ctx.fillStyle = '#9ff6ff';
      ctx.translate(W / 2, 0); ctx.scale(0.72, 1); ctx.translate(-W / 2, 0);
      for (const c of castLines) {
        if (c.k) { ctx.font = `300 40px ${TITLE}`; if ('letterSpacing' in ctx) ctx.letterSpacing = '6px'; ctx.fillText(c.k, W / 2, y); y += 70; }
        fit(ctx, c.v, SAFE / 0.72, 76, 700, TITLE, 24, 0.03);
        ctx.fillText(c.v, W / 2, y); y += 110;
      }
      ctx.restore();
    }
    y += 20;
    ctx.fillStyle = 'rgba(233,237,240,0.8)';
    for (let ln of [`${L.directedBy} ${name.toUpperCase()}`, L.music, L.catering]) {
      if (ART) { ln = ln.toLowerCase(); fit(ctx, ln, SAFE, 30, 500, SERIF, 16, 0.05); ctx.fillStyle = 'rgba(235,235,235,0.6)'; }
      else { fit(ctx, ln, SAFE, 34, 300, TITLE, 18, 0.15); if (VHS) ctx.fillStyle = 'rgba(255,140,230,0.9)'; }
      ctx.fillText(ln, W / 2, y); y += 60;
    }
    y += 50;
    TL(ctx, title, { y: y + 40, size: 110, alpha: 1, spacing: 0.05 });
    fit(ctx, L.data, SAFE, 24, 300, TITLE, 14, 0.1);
    ctx.fillStyle = 'rgba(233,237,240,0.5)';
    ctx.fillText(L.data, W / 2, H - BAR - 60);
    ctx.restore();
  }

  return { duration, cues, draw, style, meta: { title, subtitle, name }, scenes: S };
}

function fmtRange(from, to, lang) {
  const loc = lang === 'ru' ? 'ru-RU' : 'en-US';
  const o = { day: 'numeric', month: 'short' };
  const a = new Date(from).toLocaleDateString(loc, o), b = new Date(to).toLocaleDateString(loc, o);
  return (a === b ? a : `${a} - ${b}`).toUpperCase();
}

function duration_(sec, lang) {
  const m = Math.round(sec / 60);
  return lang === 'ru' ? `${m} МИН` : `${m} MINUTES`;
}
