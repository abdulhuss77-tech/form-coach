import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, byId } from '../src/exercises.js';
import { createAnalyzer } from '../src/engine.js';
import { pose, armPoints, keyframes, run, mirror } from './synth.js';

const rad = (d) => (d * Math.PI) / 180;
const reps = (ev) => ev.filter((e) => e.type === 'rep').map((e) => e.rep);
const codesOf = (rep) => rep.faults.map((f) => f.code).sort();

// Runs `make` straight and mirrored; both must give the same reps and fault codes.
function both(id, make, endMs) {
  const a = reps(run(createAnalyzer(byId(id)), make, endMs));
  const b = reps(run(createAnalyzer(byId(id)), (t) => mirror(make(t)), endMs));
  assert.deepEqual(b.map(codesOf), a.map(codesOf), 'mirrored result differs');
  return a;
}

function clean(id, make, endMs) {
  const r = both(id, make, endMs);
  assert.equal(r.length, 1, `${id}: expected 1 rep, got ${r.length}`);
  assert.deepEqual(codesOf(r[0]), [], `${id}: clean rep had faults`);
}

function faulty(id, make, endMs, code) {
  const r = both(id, make, endMs);
  assert.equal(r.length, 1, `${id}: expected 1 rep, got ${r.length}`);
  assert.ok(codesOf(r[0]).includes(code), `${id}: expected ${code}, got ${codesOf(r[0])}`);
}

// Standing, side view, facing +x.
const STAND = { shoulder: [0.5, 0.3], hip: [0.5, 0.6], knee: [0.5, 0.78], ankle: [0.5, 0.95], foot: [0.58, 0.96], ear: [0.5, 0.24] };

function standingArm({ elbowAngle, upperFromDown = 0, lean = 0 }) {
  // lean: torso tilt backwards (degrees), pivoting at the hip
  const hip = STAND.hip;
  const shoulder = [hip[0] - 0.3 * Math.sin(rad(lean)), hip[1] - 0.3 * Math.cos(rad(lean))];
  const { elbow, wrist } = armPoints({ shoulder, upperFromDown, elbowAngle });
  return pose({ ...STAND, shoulder, elbow, wrist });
}

// Lying on a bench, side view, head at -x.
function lyingArm({ elbowAngle, upperFromDown, hipLift = 0 }) {
  const shoulder = [0.4, 0.55];
  const { elbow, wrist } = armPoints({ shoulder, upperFromDown, elbowAngle });
  return pose({ shoulder, hip: [0.7, 0.55 - hipLift], knee: [0.85, 0.6], ankle: [0.9, 0.75], elbow, wrist });
}

const REP = (a, b) => [[0, a], [500, a], [1500, b], [3000, a], [4000, a]];

test('seven exercises in the planned order', () => {
  assert.deepEqual(EXERCISES.map((e) => e.id), ['deadlift', 'bench', 'lateral-raise', 'curl', 'pushdown', 'overhead-extension', 'skull-crusher']);
  for (const e of EXERCISES) {
    assert.ok(e.name && e.hint && (e.view === 'side' || e.view === 'front'), `${e.id} incomplete`);
  }
});

test('every fault has a code, cue and focus', () => {
  for (const e of EXERCISES) {
    const faults = [e.shortTurn, e.shortEnd, e.tempo?.fault, ...(e.checks || []).map((c) => c.fault), ...(e.endChecks || []).map((c) => c.fault)].filter(Boolean);
    for (const f of faults) assert.ok(f.code && f.cue && f.focus && f.label && typeof f.major === 'boolean', `${e.id} ${f.code}`);
  }
});

// ---- Bicep curl
test('curl: clean rep', () => {
  const k = keyframes(REP(165, 40));
  clean('curl', (t) => standingArm({ elbowAngle: k(t) }), 4000);
});
test('curl: swinging is flagged', () => {
  const k = keyframes(REP(165, 40));
  const lean = keyframes([[0, 0], [500, 0], [1500, 18], [3000, 0], [4000, 0]]);
  faulty('curl', (t) => standingArm({ elbowAngle: k(t), lean: lean(t) }), 4000, 'swing');
});

// ---- Triceps pushdown
test('pushdown: clean rep', () => {
  const k = keyframes(REP(80, 172));
  clean('pushdown', (t) => standingArm({ elbowAngle: k(t) }), 4000);
});
test('pushdown: no lockout is flagged', () => {
  const k = keyframes(REP(80, 135));
  faulty('pushdown', (t) => standingArm({ elbowAngle: k(t) }), 4000, 'no-lockout');
});

// ---- Overhead extension (upper arm pointing up)
test('overhead extension: clean rep', () => {
  const k = keyframes(REP(172, 60));
  clean('overhead-extension', (t) => standingArm({ elbowAngle: k(t), upperFromDown: 180 }), 4000);
});
test('overhead extension: elbows drifting forward is flagged', () => {
  const k = keyframes(REP(172, 60));
  const up = keyframes([[0, 180], [500, 180], [1500, 140], [3000, 180], [4000, 180]]);
  faulty('overhead-extension', (t) => standingArm({ elbowAngle: k(t), upperFromDown: up(t) }), 4000, 'elbows-up');
});

// ---- Skull crusher (lying, upper arm pointing up)
test('skull crusher: clean rep', () => {
  const k = keyframes(REP(172, 60));
  clean('skull-crusher', (t) => lyingArm({ elbowAngle: k(t), upperFromDown: 180 }), 4000);
});
test('skull crusher: elbow drift is flagged', () => {
  const k = keyframes(REP(172, 60));
  const up = keyframes([[0, 180], [500, 180], [1500, 145], [3000, 180], [4000, 180]]);
  faulty('skull-crusher', (t) => lyingArm({ elbowAngle: k(t), upperFromDown: up(t) }), 4000, 'elbow-drift');
});

// ---- Bench press (elbows drop beside the torso)
test('bench: clean rep', () => {
  const e = keyframes(REP(170, 80));
  const u = keyframes(REP(180, 70));
  clean('bench', (t) => lyingArm({ elbowAngle: e(t), upperFromDown: u(t) }), 4000);
});
test('bench: a shallow rep is flagged', () => {
  const e = keyframes(REP(170, 120));
  const u = keyframes(REP(180, 120));
  faulty('bench', (t) => lyingArm({ elbowAngle: e(t), upperFromDown: u(t) }), 4000, 'shallow');
});

// ---- Lateral raise (front view, both arms)
function raise(leftDeg, rightDeg, shrug = 0) {
  const L = { shoulder: [0.6, 0.3 - shrug], hip: [0.6, 0.6], ear: [0.56, 0.22] };
  const R = { shoulder: [0.4, 0.3 - shrug], hip: [0.4, 0.6], ear: [0.44, 0.22] };
  const la = armPoints({ shoulder: L.shoulder, upperFromDown: leftDeg, elbowAngle: 170, forward: 1 });
  const ra = armPoints({ shoulder: R.shoulder, upperFromDown: rightDeg, elbowAngle: 170, forward: -1 });
  return pose({ left: { ...L, ...la }, right: { ...R, ...ra } });
}
test('lateral raise: clean rep', () => {
  const k = keyframes(REP(12, 88));
  clean('lateral-raise', (t) => raise(k(t), k(t)), 4000);
});
test('lateral raise: uneven arms are flagged', () => {
  const l = keyframes(REP(12, 100));
  const r = keyframes(REP(12, 62));
  faulty('lateral-raise', (t) => raise(l(t), r(t)), 4000, 'uneven');
});

// ---- Deadlift (side view, facing +x)
function dl(phiS, phiT, phiB) {
  const ankle = [0.5, 0.95];
  const knee = [ankle[0] + 0.18 * Math.sin(rad(phiS)), ankle[1] - 0.18 * Math.cos(rad(phiS))];
  const hip = [knee[0] - 0.2 * Math.sin(rad(phiT)), knee[1] - 0.2 * Math.cos(rad(phiT))];
  const shoulder = [hip[0] + 0.28 * Math.sin(rad(phiB)), hip[1] - 0.28 * Math.cos(rad(phiB))];
  const wrist = [shoulder[0], shoulder[1] + 0.3];
  const elbow = [shoulder[0], shoulder[1] + 0.15];
  return pose({ ankle, foot: [0.6, 0.96], knee, hip, shoulder, elbow, wrist, ear: [shoulder[0] + 0.03, shoulder[1] - 0.05] });
}
const BOTTOM = [20, 65, 50];
test('deadlift: clean rep', () => {
  const u = keyframes([[0, 0], [500, 0], [1500, 1], [2500, 1], [3700, 0], [4500, 0]]);
  clean('deadlift', (t) => dl(...BOTTOM.map((v) => v * (1 - u(t)))), 4500);
});
test('deadlift: hips rising first is flagged', () => {
  // 0-0.8 s: legs straighten while the shoulders stay put; then the torso comes up.
  const make = (t) => {
    if (t <= 300) return dl(...BOTTOM);
    if (t <= 1100) {
      const a = (t - 300) / 800;
      const phiS = 20 + (5 - 20) * a;
      const phiT = 65 + (20 - 65) * a;
      const kneeY = 0.95 - 0.18 * Math.cos(rad(phiS));
      const hipY = kneeY - 0.2 * Math.cos(rad(phiT));
      const cos = Math.min(1, Math.max(0, (hipY - 0.5165) / 0.28));
      return dl(phiS, phiT, (Math.acos(cos) * 180) / Math.PI);
    }
    if (t <= 1900) {
      const a = (t - 1100) / 800;
      return dl(5 * (1 - a), 20 * (1 - a), 76 * (1 - a));
    }
    if (t <= 2500) return dl(0, 0, 0);
    if (t <= 3700) {
      const a = (t - 2500) / 1200;
      return dl(...BOTTOM.map((v) => v * a));
    }
    return dl(...BOTTOM);
  };
  faulty('deadlift', make, 4500, 'hips-first');
});
