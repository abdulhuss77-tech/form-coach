import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnalyzer } from '../src/engine.js';
import { LM, angle } from '../src/geometry.js';
import { pose, armPoints, keyframes, run, mirror } from './synth.js';

const F = (code, major = false) => ({ code, cue: `cue ${code}`, focus: `focus ${code}`, major });

const base = () => ({
  id: 't', name: 'Test', view: 'side', hint: '',
  need: ['shoulder', 'elbow', 'wrist'],
  metric: (P) => angle(P.shoulder, P.elbow, P.wrist),
  startVal: 150, turnVal: 50, concentric: 'out',
  shortTurn: F('short-turn', true),
  shortEnd: F('short-end', true),
  tempo: { minMs: 1000, fault: F('fast') },
  checks: [],
});

const frameAt = (elbowAngle) => {
  const { elbow, wrist } = armPoints({ shoulder: [0.5, 0.3], elbowAngle });
  return pose({ shoulder: [0.5, 0.3], hip: [0.5, 0.6], elbow, wrist });
};

const reps = (ev) => ev.filter((e) => e.type === 'rep').map((e) => e.rep);
const codes = (rep) => rep.faults.map((f) => f.code).sort();

test('clean rep counts once', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150], [3700, 150]]);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 3700));
  assert.equal(r.length, 1);
  assert.deepEqual(codes(r[0]), []);
  assert.equal(r[0].score, 100);
  assert.equal(r[0].index, 1);
});

test('start event comes before the rep', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150], [3700, 150]]);
  const ev = run(createAnalyzer(base()), (t) => frameAt(k(t)), 3700);
  const iStart = ev.findIndex((e) => e.type === 'start');
  const iRep = ev.findIndex((e) => e.type === 'rep');
  assert.ok(iStart >= 0 && iStart < iRep);
  assert.equal(ev[iStart].index, 1);
});

test('half rep is counted and flagged short of the turn', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 90], [2700, 150], [3700, 150]]);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 3700));
  assert.equal(r.length, 1);
  assert.deepEqual(codes(r[0]), ['short-turn']);
  assert.equal(r[0].score, 75);
});

test('tiny wobble is ignored', () => {
  const k = keyframes([[0, 150], [500, 150], [1000, 135], [1500, 150], [2500, 150]]);
  assert.equal(reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 2500)).length, 0);
});

test('jitter does not double count', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150], [3700, 150]]);
  const noisy = (t) => frameAt(Math.min(178, k(t) + 5 * Math.sin(t / 23)));
  const r = reps(run(createAnalyzer(base()), noisy, 3700));
  assert.equal(r.length, 1);
  assert.deepEqual(codes(r[0]), []);
});

test('long hold at the top is one rep with no tempo fault', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [4500, 50], [6500, 150], [7500, 150]]);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 7500));
  assert.equal(r.length, 1);
  assert.deepEqual(codes(r[0]), []);
  assert.ok(r[0].eccentricMs >= 1500, `eccentric ${r[0].eccentricMs}`);
});

test('fast lowering is flagged', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [1900, 150], [3000, 150]]);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 3000));
  assert.equal(r.length, 1);
  assert.deepEqual(codes(r[0]), ['fast']);
});

test('not returning fully to the start is flagged', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 132], [4000, 132]]);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 4000));
  assert.equal(r.length, 1);
  assert.deepEqual(codes(r[0]), ['short-end']);
});

test('three reps in a row are numbered 1 to 3', () => {
  const keys = [[0, 150], [300, 150]];
  for (let i = 0; i < 3; i++) {
    const t = 300 + i * 2400;
    keys.push([t + 1000, 50], [t + 2200, 150], [t + 2400, 150]);
  }
  const k = keyframes(keys);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 8000));
  assert.deepEqual(r.map((x) => x.index), [1, 2, 3]);
});

test('joints out of view give one lost and one found, and no reps', () => {
  const make = (t) => {
    const lm = frameAt(150);
    if (t >= 1000 && t < 1400) lm[LM.leftWrist].visibility = 0.1;
    return lm;
  };
  const ev = run(createAnalyzer(base()), make, 2500);
  assert.equal(ev.filter((e) => e.type === 'lost').length, 1);
  assert.equal(ev.filter((e) => e.type === 'found').length, 1);
  assert.equal(reps(ev).length, 0);
});

test('finish() flushes a rep that ends on the last frame', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150]]);
  const a = createAnalyzer(base());
  let ev = [];
  for (let t = 0; t <= 2700; t += 1000 / 30) ev.push(...a.update({ t, lm: frameAt(k(t)) }));
  assert.equal(reps(ev).length, 0);
  ev = a.finish();
  assert.equal(reps(ev).length, 1);
});

test('a mid-rep check fires one fault event and lands on the rep', () => {
  const cfg = base();
  cfg.checks = [{ fault: F('deep'), test: (P, b, ctx) => ctx.p > 0.7 }];
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150], [3700, 150]]);
  const ev = run(createAnalyzer(cfg), (t) => frameAt(k(t)), 3700);
  const faults = ev.filter((e) => e.type === 'fault');
  assert.equal(faults.length, 1);
  assert.equal(faults[0].fault.code, 'deep');
  assert.equal(faults[0].index, 1);
  assert.deepEqual(codes(reps(ev)[0]), ['deep']);
});

test('picks the side that faces the camera', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150], [3700, 150]]);
  const a = createAnalyzer(base());
  const r = reps(run(a, (t) => mirror(frameAt(k(t))), 3700));
  assert.equal(a.side, 'right');
  assert.equal(r.length, 1);
});

test('checks compare against the start position, not the frame the rep began', () => {
  const cfg = base();
  let seen = null;
  cfg.checks = [{ fault: F('x'), test: (P, b) => { seen ??= b.wrist.y; return false; } }];
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150], [3700, 150]]);
  run(createAnalyzer(cfg), (t) => frameAt(k(t)), 3700);
  const startY = frameAt(150)[LM.leftWrist].y;
  assert.ok(Math.abs(seen - startY) < 0.01, `base wrist y ${seen} vs start ${startY}`);
});

test('an early check seen before the rep starts lands on that rep', () => {
  const cfg = base();
  // fires while the arm is between the start position and the rep threshold
  cfg.checks = [{ early: true, fault: F('early'), test: (P, b, ctx) => ctx.p > 0.1 && ctx.p < 0.3 }];
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 150], [3700, 150]]);
  const ev = run(createAnalyzer(cfg), (t) => frameAt(k(t)), 3700);
  const iStart = ev.findIndex((e) => e.type === 'start');
  assert.equal(ev[iStart + 1].type, 'fault');
  assert.equal(ev[iStart + 1].fault.code, 'early');
  assert.deepEqual(codes(reps(ev)[0]), ['early']);
});

test('reps that never return to the start are still counted and flagged', () => {
  // constant-tension curls: down only to 115 between reps (p 0.35), never back to 150
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2700, 115], [3700, 50], [4900, 115], [5900, 50], [7100, 150], [8100, 150]]);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 8100));
  assert.equal(r.length, 3);
  assert.deepEqual(codes(r[0]), ['short-end']);
  assert.deepEqual(codes(r[1]), ['short-end']);
  assert.deepEqual(codes(r[2]), []);
  assert.deepEqual(r.map((x) => x.index), [1, 2, 3]);
});

test('a slow lowering with a pause halfway is still one rep', () => {
  const k = keyframes([[0, 150], [500, 150], [1500, 50], [2500, 100], [3500, 100], [4500, 150], [5500, 150]]);
  const r = reps(run(createAnalyzer(base()), (t) => frameAt(k(t)), 5500));
  assert.equal(r.length, 1);
  assert.deepEqual(codes(r[0]), []);
});
