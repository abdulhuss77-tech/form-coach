// The seven exercises: how a rep is measured and which form faults are checked.
// All numbers are starting values, tuned by testing on real sets.

import { angle, angleFromVertical } from './geometry.js';

const F = (code, cue, label, focus, major = false) => ({ code, cue, label, focus, major });

const DEG = 180 / Math.PI;
const VIS = 0.5;
const visible = (p) => (p?.visibility ?? 0) >= VIS;

// Signed angles (degrees) in image space; compare them with angDiff.
const signed = (from, to) => Math.atan2(to.x - from.x, to.y - from.y) * DEG; // 0 = straight down
const angDiff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

const elbowAngle = (P) => angle(P.shoulder, P.elbow, P.wrist);
const upperArm = (P) => signed(P.shoulder, P.elbow);
const torso = (P) => signed(P.hip, P.shoulder);
const changedBy = (f, limit) => (P, base) => angDiff(f(P), f(base)) > limit;

const ARM = ['shoulder', 'elbow', 'wrist'];

// ---------------------------------------------------------------- deadlift
const deadlift = {
  id: 'deadlift',
  name: 'Deadlift',
  view: 'side',
  hint: 'Side view. Phone at hip height, 2–3 m away, with your whole body and the bar in frame.',
  need: ['shoulder', 'hip', 'knee', 'ankle'],
  metric: (P) => angle(P.shoulder, P.hip, P.knee),
  startVal: 95,
  turnVal: 165,
  concentric: 'out',
  shortTurn: F('no-lockout', 'Hips through', 'No full lockout', 'standing all the way up, hips through at the top', true),
  checks: [
    {
      fault: F('hips-first', 'Chest up, push the floor', 'Hips rose first', 'pushing the floor away so your chest and hips rise together', true),
      early: true,
      test: (P, base, ctx) => {
        if (ctx.p >= 0.4) return false;
        const hipRise = base.hip.y - P.hip.y;
        const shoulderRise = base.shoulder.y - P.shoulder.y;
        return hipRise > 0.12 * ctx.scale && shoulderRise < 0.4 * hipRise;
      },
    },
    {
      fault: F('bar-drift', 'Keep the bar close', 'Bar drifted forward', 'keeping the bar close to your legs the whole way'),
      test: (P, base, ctx) => {
        if (!visible(P.wrist)) return false;
        const facing = Math.sign(base.shoulder.x - base.hip.x) || 1;
        const midfoot = visible(P.foot) ? (P.ankle.x + P.foot.x) / 2 : P.ankle.x + facing * 0.1 * ctx.scale;
        return Math.abs(P.wrist.x - midfoot) > 0.25 * ctx.scale;
      },
    },
    {
      fault: F('lean-back', "Don't lean back", 'Leaned back at the top', 'finishing tall without leaning back'),
      test: (P, base, ctx) => {
        if (ctx.p < 0.92) return false;
        const facing = Math.sign(base.shoulder.x - base.hip.x) || 1;
        return (P.shoulder.x - P.hip.x) * facing < -0.12 * ctx.scale;
      },
    },
  ],
  endChecks: [
    {
      fault: F('no-lockout', 'Hips through', 'No full lockout', 'standing all the way up, hips through at the top', true),
      test: (s) => visible(s.Pturn.ankle) && angle(s.Pturn.hip, s.Pturn.knee, s.Pturn.ankle) < 160,
    },
  ],
};

// ---------------------------------------------------------------- bench press
const bench = {
  id: 'bench',
  name: 'Bench press',
  view: 'side',
  hint: 'Side view. Phone at bench height, side-on, about 2 m away, with your arms, shoulders and hips in frame.',
  need: ARM,
  metric: elbowAngle,
  startVal: 160,
  turnVal: 90,
  concentric: 'back',
  shortTurn: F('shallow', 'Touch your chest', 'Stopped short of the chest', 'bringing the bar all the way down to your chest', true),
  shortEnd: F('no-lockout', 'Lock it out', 'No full lockout', 'locking your elbows out at the top', true),
  tempo: { minMs: 600, fault: F('bounce', 'Control the bottom', 'Dropped too fast', 'lowering under control instead of bouncing') },
  checks: [
    {
      fault: F('hips-up', 'Hips down', 'Hips lifted', 'keeping your hips on the bench'),
      test: (P, base, ctx) => visible(P.hip) && visible(base.hip) && base.hip.y - P.hip.y > 0.1 * ctx.scale,
    },
  ],
};

// ---------------------------------------------------------------- lateral raise (front view)
const raiseAngle = (S) => angle(S.hip, S.shoulder, S.elbow);
const earGap = (S) => S.shoulder.y - S.ear.y;

const lateralRaise = {
  id: 'lateral-raise',
  name: 'Lateral raise',
  view: 'front',
  hint: 'Face the phone. Chest height, 2–3 m away, with your head, arms and hips in frame.',
  need: ['shoulder', 'elbow', 'hip'],
  metric: (P) => (raiseAngle(P.left) + raiseAngle(P.right)) / 2,
  startVal: 25,
  turnVal: 72,
  concentric: 'out',
  shortTurn: F('low', 'Up to shoulder height', 'Arms stayed low', 'raising your arms to shoulder height', true),
  tempo: { minMs: 1000, fault: F('fast', 'Slow it down', 'Lowered too fast', 'lowering slowly, about two seconds down') },
  checks: [
    {
      fault: F('uneven', 'Keep them even', 'Arms uneven', 'raising both arms to the same height'),
      test: (P, base, ctx) => ctx.p > 0.5 && Math.abs(raiseAngle(P.left) - raiseAngle(P.right)) > 15,
    },
    {
      fault: F('shrug', 'Shoulders down', 'Shrugged', 'keeping your shoulders down, away from your ears'),
      test: (P, base) => ['left', 'right'].some((s) => {
        const S = P[s];
        const B = base[s];
        if (!visible(S.ear) || !visible(B.ear) || earGap(B) <= 0) return false;
        return earGap(S) < 0.75 * earGap(B);
      }),
    },
    {
      fault: F('swing', 'No swinging', 'Body swung', 'keeping your body still and letting your shoulders do the work'),
      test: (P, base, ctx) => {
        const mid = (Q) => (Q.left.hip.y + Q.right.hip.y) / 2;
        return Math.abs(mid(P) - mid(base)) > 0.08 * ctx.scale;
      },
    },
  ],
};

// ---------------------------------------------------------------- bicep curl
const curl = {
  id: 'curl',
  name: 'Bicep curl',
  view: 'side',
  hint: 'Side view. Phone at waist height, about 2 m away, with your shoulder, elbow, wrist and hip in frame.',
  need: [...ARM, 'hip'],
  metric: elbowAngle,
  startVal: 150,
  turnVal: 50,
  concentric: 'out',
  shortTurn: F('not-top', 'Squeeze to the top', 'Stopped short of the top', 'squeezing all the way to the top', true),
  shortEnd: F('not-straight', 'Straighten all the way', "Didn't straighten fully", 'straightening your arms fully at the bottom', true),
  tempo: { minMs: 1000, fault: F('fast', 'Slow it down', 'Lowered too fast', 'lowering slowly, about two seconds down') },
  checks: [
    {
      fault: F('elbow-drift', 'Pin your elbows', 'Elbows drifted', 'pinning your elbows to your sides'),
      test: (P) => angleFromVertical(P.shoulder, P.elbow) > 35,
    },
    {
      fault: F('swing', "Don't swing", 'Body swung', 'keeping your body still and letting your arms do the work'),
      test: changedBy(torso, 10),
    },
  ],
};

// ---------------------------------------------------------------- triceps pushdown
const pushdown = {
  id: 'pushdown',
  name: 'Triceps pushdown',
  view: 'side',
  hint: 'Side view. Phone at waist height, about 2 m away, with your shoulder, elbow, wrist and hip in frame.',
  need: [...ARM, 'hip'],
  metric: elbowAngle,
  startVal: 90,
  turnVal: 160,
  concentric: 'out',
  shortTurn: F('no-lockout', 'Lock it out', 'No full lockout', 'locking your elbows out at the bottom', true),
  tempo: { minMs: 800, fault: F('fast', 'Control it up', 'Came up too fast', 'letting the weight up slowly') },
  checks: [
    { fault: F('elbow-drift', 'Elbows still', 'Elbows moved', 'keeping your elbows fixed at your sides'), test: changedBy(upperArm, 25) },
    { fault: F('rock', 'Stay still', 'Body rocked', 'keeping your body still'), test: changedBy(torso, 10) },
  ],
};

// ---------------------------------------------------------------- overhead triceps extension
const overheadExtension = {
  id: 'overhead-extension',
  name: 'Overhead extension',
  view: 'side',
  hint: 'Side view. Phone at chest height, about 2 m away, with room above your head for your hands.',
  need: ARM,
  metric: elbowAngle,
  startVal: 160,
  turnVal: 70,
  concentric: 'back',
  shortTurn: F('shallow', 'Go deeper', 'Short stretch', 'lowering the weight further behind your head', true),
  shortEnd: F('no-lockout', 'Lock it out', 'No full lockout', 'locking your elbows out at the top', true),
  checks: [
    {
      fault: F('elbows-up', 'Elbows up', 'Elbows drifted forward', 'keeping your elbows pointing at the ceiling'),
      test: (P) => angleFromVertical(P.shoulder, P.elbow, true) > 30,
    },
  ],
};

// ---------------------------------------------------------------- skull crusher
const skullCrusher = {
  id: 'skull-crusher',
  name: 'Skull crusher',
  view: 'side',
  hint: 'Side view. Phone at bench height, side-on, about 2 m away, with your arms and shoulders in frame.',
  need: ARM,
  metric: elbowAngle,
  startVal: 160,
  turnVal: 70,
  concentric: 'back',
  shortTurn: F('shallow', 'Go deeper', 'Short stretch', 'lowering the weight all the way to your forehead', true),
  shortEnd: F('no-lockout', 'Lock it out', 'No full lockout', 'locking your elbows out at the top', true),
  checks: [
    { fault: F('elbow-drift', 'Keep elbows still', 'Elbows moved', 'keeping your upper arms still'), test: changedBy(upperArm, 25) },
  ],
};

export const EXERCISES = [deadlift, bench, lateralRaise, curl, pushdown, overheadExtension, skullCrusher];

export function byId(id) {
  return EXERCISES.find((e) => e.id === id) || null;
}
