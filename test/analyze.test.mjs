import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, cleanTitle, toRoman, e1rm } from '../public/js/analyze.js';
import { DEMO_WORKOUTS, DEMO_TEMPLATES } from '../public/js/demo-data.js';

test('cleanTitle splits equipment', () => {
  assert.deepEqual(cleanTitle('Bench Press (Barbell)'), { main: 'Bench Press', gear: 'Barbell' });
  assert.deepEqual(cleanTitle('Plank'), { main: 'Plank', gear: '' });
});

test('roman numerals', () => { assert.equal(toRoman(3), 'III'); assert.equal(toRoman(14), 'XIV'); });
test('epley', () => { assert.equal(e1rm(100, 1), 100); assert.ok(Math.abs(e1rm(100, 10) - 133.33) < 0.01); });

test('empty history is safe', () => {
  const a = analyze([], {});
  assert.equal(a.workouts, 0); assert.equal(a.pr, null);
});

test('demo weeks produce a full cast and a progress hero', () => {
  const a = analyze(DEMO_WORKOUTS, DEMO_TEMPLATES, { name: 'Demo' });
  assert.equal(a.workouts, 6);
  assert.equal(a.nemesis.main, 'Lat Pulldown');         // most sets at RPE 9.5+
  assert.notEqual(a.lead.id, a.nemesis.id);
  assert.equal(a.hero.kind, 'growth');
  assert.equal(a.hero.exercise.main, 'Bench Press');    // 30x10 -> 35x12, biggest e1RM gain
  assert.equal(Math.round(a.hero.pct * 100), 23);
  assert.equal(a.title, 'Bench Press');
  assert.equal(a.pr.exercise.main, 'Leg Press');        // heaviest set is no longer the hero
  assert.equal(a.neglected.group, 'glutes');
  assert.ok(a.totalVolumeKg > 10000);
});

test('first week falls back to growth inside the week, then to the heaviest set', async () => {
  const { DEMO_WORKOUTS: all } = await import('../public/js/demo-data.js');
  const one = analyze(all.slice(3), DEMO_TEMPLATES);
  assert.equal(one.hero.kind, 'growthInWeek');
  const single = analyze(all.slice(3, 4), DEMO_TEMPLATES);
  assert.equal(single.hero.kind, 'heaviest');
  assert.equal(single.hero.exercise.main, 'Leg Press');
});

test('bodyweight growth uses reps when nothing is loaded', () => {
  const mk = (d, r) => ({ start_time: d, exercises: [{ exercise_template_id: 'P', title: 'Pull Up', sets: [{ type: 'normal', reps: r }] }] });
  const a = analyze([mk('2026-12-01T10:00:00Z', 8), mk('2026-12-09T10:00:00Z', 10)], {});
  assert.equal(a.hero.kind, 'growth'); assert.equal(Math.round(a.hero.pct * 100), 25);
});

test('bodyweight only falls back to reps', () => {
  const w = [{ start_time: '2026-01-01T10:00:00Z', end_time: '2026-01-01T10:30:00Z', exercises: [{ exercise_template_id: 'x', title: 'Pull Up', sets: [{ type: 'normal', reps: 12 }, { type: 'normal', reps: 8 }] }] }];
  const a = analyze(w, {});
  assert.equal(a.pr.kind, 'reps'); assert.equal(a.pr.value, 12);
  assert.equal(a.nemesis.reason, 'drop');
});

test('warmups do not count', () => {
  const w = [{ start_time: '2026-01-01T10:00:00Z', exercises: [{ exercise_template_id: 'x', title: 'Squat', sets: [{ type: 'warmup', weight_kg: 200, reps: 1 }, { type: 'normal', weight_kg: 60, reps: 5 }] }] }];
  const a = analyze(w, {});
  assert.equal(a.pr.value, 60); assert.equal(a.totalSets, 1);
});

test('week stats on the demo week', async () => {
  const { weekStats } = await import('../public/js/analyze.js');
  const w = weekStats(DEMO_WORKOUTS);
  assert.equal(w.workouts, 3);
  assert.equal(w.firstWeek, false);
  assert.ok(w.deltaVolumePct > 0);
  assert.ok(w.newBests > 0);
  assert.equal(w.top.weight_kg, 100);
});

test('week stats compare with the week before and count new bests', async () => {
  const { weekStats } = await import('../public/js/analyze.js');
  const mk = (d, kg) => ({ start_time: d, end_time: d, exercises: [{ exercise_template_id: 'B', title: 'Bench', sets: [{ type: 'normal', weight_kg: kg, reps: 10 }] }] });
  const w = weekStats([mk('2026-12-01T10:00:00Z', 50), mk('2026-12-09T10:00:00Z', 55)]);
  assert.equal(w.workouts, 1); assert.equal(w.newBests, 1); assert.equal(w.deltaVolumePct, 10); assert.equal(w.firstWeek, false);
});

test('latest photo is picked from media', async () => {
  const { latestPhoto } = await import('../public/js/analyze.js');
  assert.equal(latestPhoto([{ id: 'a', start_time: '2026-01-01', media: [{ type: 'image', url: 'https://x.cloudfront.net/a.jpg' }] }, { id: 'b', start_time: '2026-01-02', media: [] }]).workoutId, 'a');
  assert.equal(latestPhoto([{ id: 'a', start_time: '2026-01-01', media: [] }]), null);
});
