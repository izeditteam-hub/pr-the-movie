// PR: The Movie - turns Hevy workouts into a trailer script.
// Pure functions, no DOM. Works in the browser and in Node (tests).

const WORKING_TYPES = new Set(['normal', 'failure', 'dropset']);

// Muscle groups a trailer can threaten you about.
const MAJOR_GROUPS = [
  'chest', 'lats', 'upper_back', 'shoulders', 'biceps', 'triceps',
  'quadriceps', 'hamstrings', 'glutes', 'calves', 'abdominals', 'lower_back',
];

const DAY = 24 * 3600 * 1000;

export function cleanTitle(title) {
  // "Bench Press (Barbell)" -> { main: "Bench Press", gear: "Barbell" }
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(title || '');
  if (m) return { main: m[1].trim(), gear: m[2].trim() };
  return { main: (title || '').trim(), gear: '' };
}

export function e1rm(weight, reps) {
  if (!weight || !reps) return 0;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30); // Epley
}

function isHard(set) {
  return set.type === 'failure' || (typeof set.rpe === 'number' && set.rpe >= 9.5);
}

/**
 * @param {Array} workouts  Hevy API workout objects
 * @param {Object} templates map exercise_template_id -> { primary_muscle_group, title }
 * @param {Object} opts { name, now }
 */
export function analyze(workouts, templates = {}, opts = {}) {
  const ws = [...(workouts || [])]
    .filter(w => w && w.start_time)
    .sort((a, b) => new Date(a.start_time) - new Date(b.start_time));

  const out = {
    name: opts.name || '',
    workouts: ws.length,
    firstDate: ws[0]?.start_time || null,
    lastDate: ws[ws.length - 1]?.start_time || null,
    totalVolumeKg: 0,
    totalSets: 0,
    totalReps: 0,
    totalSeconds: 0,
    totalMeters: 0,
    maxRpe: null,
    exercises: [],
    lead: null,
    cast: [],
    stuntDouble: null,
    nemesis: null,
    pr: null,
    neglected: null,
    trend: 'origins',
    title: '',
    sequel: 1,
  };
  if (!ws.length) return out;

  const ex = new Map();
  const lastByGroup = new Map();
  const volumeByWorkout = [];

  for (const w of ws) {
    const t0 = new Date(w.start_time).getTime();
    const t1 = w.end_time ? new Date(w.end_time).getTime() : t0;
    out.totalSeconds += Math.max(0, (t1 - t0) / 1000);
    let wVol = 0;

    for (const e of w.exercises || []) {
      const id = e.exercise_template_id || e.title;
      if (!ex.has(id)) {
        ex.set(id, {
          id, title: e.title, ...cleanTitle(e.title),
          group: templates[id]?.primary_muscle_group || null,
          sets: 0, reps: 0, volume: 0, hardSets: 0, sessions: 0,
          best: null, bestE1rm: 0, maxRepsSet: null, maxSeconds: 0, maxMeters: 0,
          last: null, repDrop: 0, dropReps: null,
        });
      }
      const s = ex.get(id);
      s.sessions += 1;
      s.last = w.start_time;
      const working = (e.sets || []).filter(x => WORKING_TYPES.has(x.type || 'normal'));
      const repsList = [];
      for (const set of working) {
        s.sets += 1; out.totalSets += 1;
        const reps = set.reps || 0;
        const kg = set.weight_kg || 0;
        s.reps += reps; out.totalReps += reps;
        const vol = kg * reps;
        s.volume += vol; out.totalVolumeKg += vol; wVol += vol;
        if (set.distance_meters) { out.totalMeters += set.distance_meters; s.maxMeters = Math.max(s.maxMeters, set.distance_meters); }
        if (set.duration_seconds) s.maxSeconds = Math.max(s.maxSeconds, set.duration_seconds);
        if (isHard(set)) s.hardSets += 1;
        if (typeof set.rpe === 'number') out.maxRpe = Math.max(out.maxRpe ?? 0, set.rpe);
        if (kg && reps) {
          if (!s.best || kg > s.best.weight_kg || (kg === s.best.weight_kg && reps > s.best.reps)) {
            s.best = { weight_kg: kg, reps, rpe: set.rpe ?? null, date: w.start_time };
          }
          s.bestE1rm = Math.max(s.bestE1rm, e1rm(kg, reps));
        }
        if (reps && (!s.maxRepsSet || reps > s.maxRepsSet.reps)) s.maxRepsSet = { reps, date: w.start_time };
        if (reps) repsList.push(reps);
      }
      if (repsList.length > 1) {
        const drop = repsList[0] - Math.min(...repsList);
        if (drop > s.repDrop || (drop === s.repDrop && drop > 0 && !s.dropReps)) { s.repDrop = drop; s.dropReps = repsList.slice(); }
      }
      const g = s.group;
      if (g) lastByGroup.set(g, w.start_time);
    }
    volumeByWorkout.push(wVol);
  }

  const list = [...ex.values()];
  out.exercises = list;

  const byPresence = [...list].sort((a, b) => b.sets - a.sets || b.volume - a.volume);
  out.lead = byPresence[0] || null;
  out.cast = byPresence.slice(1, 6);
  out.stuntDouble = byPresence.length > 2 ? byPresence[byPresence.length - 1] : null;

  // Nemesis: most sets taken to the edge. Fallback: biggest rep drop, then the lead.
  const hard = [...list].sort((a, b) => b.hardSets - a.hardSets || b.repDrop - a.repDrop);
  if (hard[0] && hard[0].hardSets > 0) out.nemesis = { ...hard[0], reason: 'hard' };
  else {
    const drop = [...list].sort((a, b) => b.repDrop - a.repDrop)[0];
    out.nemesis = drop && drop.repDrop > 0 ? { ...drop, reason: 'drop' } : (out.lead ? { ...out.lead, reason: 'lead' } : null);
  }
  if (out.nemesis && out.lead && out.nemesis.id === out.lead.id && list.length > 1 && out.nemesis.reason === 'lead') {
    out.nemesis = { ...byPresence[1], reason: 'lead' };
  }

  // The BRAAAM moment: heaviest single set. Bodyweight/cardio fallbacks.
  const heavy = list.filter(e => e.best).sort((a, b) => b.best.weight_kg - a.best.weight_kg || b.best.reps - a.best.reps)[0];
  if (heavy) out.pr = { kind: 'weight', exercise: heavy, value: heavy.best.weight_kg, reps: heavy.best.reps, date: heavy.best.date };
  else {
    const reps = list.filter(e => e.maxRepsSet).sort((a, b) => b.maxRepsSet.reps - a.maxRepsSet.reps)[0];
    const dist = list.filter(e => e.maxMeters).sort((a, b) => b.maxMeters - a.maxMeters)[0];
    const dur = list.filter(e => e.maxSeconds).sort((a, b) => b.maxSeconds - a.maxSeconds)[0];
    if (reps) out.pr = { kind: 'reps', exercise: reps, value: reps.maxRepsSet.reps, date: reps.maxRepsSet.date };
    else if (dist) out.pr = { kind: 'meters', exercise: dist, value: dist.maxMeters };
    else if (dur) out.pr = { kind: 'seconds', exercise: dur, value: dur.maxSeconds };
  }

  // The muscle group that will not forgive you.
  const ref = opts.now ? new Date(opts.now).getTime() : new Date(out.lastDate).getTime();
  const neglect = MAJOR_GROUPS.map(g => {
    const last = lastByGroup.get(g);
    return { group: g, last: last || null, days: last ? Math.round((ref - new Date(last).getTime()) / DAY) : Infinity };
  }).sort((a, b) => b.days - a.days);
  const known = Object.keys(templates).length > 0 || list.some(e => e.group);
  out.neglected = known ? neglect[0] : null;

  // Trend for the subtitle.
  if (ws.length >= 4) {
    const half = Math.floor(volumeByWorkout.length / 2);
    const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
    const first = avg(volumeByWorkout.slice(0, half));
    const second = avg(volumeByWorkout.slice(half));
    const gapDays = ws.slice(1).reduce((m, w, i) => Math.max(m, (new Date(w.start_time) - new Date(ws[i].start_time)) / DAY), 0);
    if (gapDays >= 21) out.trend = 'return';
    else if (second > first * 1.08) out.trend = 'rise';
    else if (second < first * 0.92) out.trend = 'fall';
    else out.trend = 'reckoning';
  }

  // The hero of the film is the exercise of the BRAAAM moment; the lead is the most present
  // exercise that is not also the nemesis.
  if (out.nemesis && out.lead && out.nemesis.id === out.lead.id && out.nemesis.reason === 'hard') {
    const alt = byPresence.find(e => e.id !== out.nemesis.id);
    if (alt) { out.lead = alt; out.cast = byPresence.filter(e => e.id !== alt.id).slice(0, 5); }
  }
  out.week = weekStats(ws);
  out.photo = latestPhoto(ws);
  out.hero = progressHero(ws, ex, out.pr);

  const hero = out.hero?.exercise || out.pr?.exercise || out.lead;
  out.sequel = Math.max(1, hero ? hero.sessions : 1);
  out.title = hero ? hero.main : '';
  return out;
}

function workoutTotals(list) {
  const r = { workouts: list.length, volume: 0, sets: 0, reps: 0, seconds: 0 };
  for (const w of list) {
    const t0 = new Date(w.start_time).getTime();
    const t1 = w.end_time ? new Date(w.end_time).getTime() : t0;
    r.seconds += Math.max(0, (t1 - t0) / 1000);
    for (const e of w.exercises || []) for (const s of e.sets || []) {
      if (!WORKING_TYPES.has(s.type || 'normal')) continue;
      r.sets += 1; r.reps += s.reps || 0; r.volume += (s.weight_kg || 0) * (s.reps || 0);
    }
  }
  return r;
}

// The last 7 days of training (ending on the last workout), compared with the 7 days before.
export function weekStats(ws) {
  if (!ws.length) return null;
  const end = new Date(ws[ws.length - 1].start_time).getTime();
  const from = end - 7 * DAY + 3600e3; // same weekday a week ago does not count twice
  const thisWeek = ws.filter(w => new Date(w.start_time).getTime() >= from);
  const prevWeek = ws.filter(w => { const t = new Date(w.start_time).getTime(); return t < from && t >= from - 7 * DAY; });
  const before = ws.filter(w => new Date(w.start_time).getTime() < from);
  const cur = workoutTotals(thisWeek);
  const prev = prevWeek.length ? workoutTotals(prevWeek) : null;

  // Personal bests set this week: heavier than anything logged before this week.
  const bestBefore = new Map();
  for (const w of before) for (const e of w.exercises || []) for (const s of e.sets || []) {
    if (!WORKING_TYPES.has(s.type || 'normal') || !s.weight_kg || !s.reps) continue;
    const id = e.exercise_template_id || e.title;
    bestBefore.set(id, Math.max(bestBefore.get(id) || 0, s.weight_kg));
  }
  let newBests = 0; let top = null;
  const seen = new Set();
  for (const w of thisWeek) for (const e of w.exercises || []) for (const s of e.sets || []) {
    if (!WORKING_TYPES.has(s.type || 'normal') || !s.weight_kg || !s.reps) continue;
    const id = e.exercise_template_id || e.title;
    if (bestBefore.has(id) && s.weight_kg > bestBefore.get(id) && !seen.has(id)) { newBests += 1; seen.add(id); }
    if (!top || s.weight_kg > top.weight_kg) top = { weight_kg: s.weight_kg, reps: s.reps, title: e.title };
  }
  const firstAt = new Date(ws[0].start_time).getTime();
  return {
    ...cur,
    prev,
    historyDays: Math.round((end - firstAt) / DAY),
    from: thisWeek[0]?.start_time || null,
    to: thisWeek[thisWeek.length - 1]?.start_time || null,
    newBests,
    firstWeek: before.length === 0,
    deltaVolumePct: prev && prev.volume > 0 ? Math.round(((cur.volume - prev.volume) / prev.volume) * 100) : null,
    top,
  };
}

function bestSet(sets) {
  // Strongest working set by estimated 1RM; bodyweight sets by reps.
  let best = null;
  for (const s of sets) {
    if (!WORKING_TYPES.has(s.type || 'normal') || !s.reps) continue;
    const score = s.weight_kg ? e1rm(s.weight_kg, s.reps) : 0;
    if (!best || score > best.score || (score === best.score && s.reps > best.reps)) best = { weight_kg: s.weight_kg || 0, reps: s.reps, score };
  }
  return best;
}

function bestByExercise(list) {
  const m = new Map();
  for (const w of list) for (const e of w.exercises || []) {
    const id = e.exercise_template_id || e.title;
    const b = bestSet(e.sets || []);
    if (!b) continue;
    const cur = m.get(id);
    if (!cur || b.score > cur.score || (b.score === cur.score && b.reps > cur.reps)) m.set(id, { ...b, title: e.title });
  }
  return m;
}

function growth(from, to) {
  if (from.weight_kg && to.weight_kg) return (to.score - from.score) / from.score;
  if (!from.weight_kg && !to.weight_kg) return (to.reps - from.reps) / from.reps;
  return -Infinity; // bodyweight vs loaded: not comparable
}

/**
 * The hero of the film is the exercise that grew the most.
 * 1) this week vs everything before it (estimated 1RM, or reps for bodyweight)
 * 2) first week: first session vs last session inside the week
 * 3) nothing to compare: the heaviest set, and the trailer says so
 */
export function progressHero(ws, exMap, pr) {
  if (!ws.length) return null;
  const end = new Date(ws[ws.length - 1].start_time).getTime();
  const from = end - 7 * DAY + 3600e3;
  const thisWeek = ws.filter(w => new Date(w.start_time).getTime() >= from);
  const before = ws.filter(w => new Date(w.start_time).getTime() < from);

  const pick = cands => {
    const ok = cands.filter(c => c.pct > 0 && Number.isFinite(c.pct));
    const loaded = ok.filter(c => c.to.weight_kg);
    const pool = loaded.length ? loaded : ok;
    return pool.sort((a, b) => b.pct - a.pct)[0] || null;
  };

  if (before.length) {
    const prev = bestByExercise(before), now = bestByExercise(thisWeek);
    const c = [...now].filter(([id]) => prev.has(id)).map(([id, to]) => ({ id, from: prev.get(id), to, pct: growth(prev.get(id), to) }));
    const h = pick(c);
    if (h) return { kind: 'growth', exercise: exMap.get(h.id), pct: h.pct, from: h.from, to: h.to };
  }
  // Inside the week: the first session of an exercise vs its last one.
  const sessions = new Map();
  for (const w of thisWeek) for (const e of w.exercises || []) {
    const id = e.exercise_template_id || e.title;
    const b = bestSet(e.sets || []);
    if (!b) continue;
    if (!sessions.has(id)) sessions.set(id, []);
    sessions.get(id).push(b);
  }
  const c2 = [...sessions].filter(([, l]) => l.length > 1).map(([id, l]) => ({ id, from: l[0], to: l[l.length - 1], pct: growth(l[0], l[l.length - 1]) }));
  const h2 = pick(c2);
  if (h2) return { kind: 'growthInWeek', exercise: exMap.get(h2.id), pct: h2.pct, from: h2.from, to: h2.to };
  if (pr) return { kind: 'heaviest', exercise: pr.exercise, pct: null, to: { weight_kg: pr.kind === 'weight' ? pr.value : 0, reps: pr.reps || (pr.kind === 'reps' ? pr.value : 0) }, pr };
  return null;
}

// Newest workout photo, if the user attached one in Hevy.
export function latestPhoto(ws) {
  for (let i = ws.length - 1; i >= 0; i--) {
    for (const m of ws[i].media || []) {
      const url = typeof m === 'string' ? m : (m && (m.url || m.image_url || m.src));
      const type = typeof m === 'object' && m ? (m.type || 'image') : 'image';
      if (url && /^https:\/\//.test(url) && !/video/i.test(type)) return { url, workoutId: ws[i].id, date: ws[i].start_time };
    }
  }
  return null;
}

export function fmtNumber(n, locale = 'en') {
  const loc = locale === 'ru' ? 'ru-RU' : 'en-US';
  if (n < 100 && !Number.isInteger(n)) return (Math.round(n * 10) / 10).toLocaleString(loc);
  return Math.round(n).toLocaleString(loc);
}

export function toRoman(n) {
  const map = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let r = ''; let x = Math.max(1, Math.floor(n));
  for (const [v, s] of map) while (x >= v) { r += s; x -= v; }
  return r;
}
