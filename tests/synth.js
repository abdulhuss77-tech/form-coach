// Synthetic landmark builders for tests. Coordinates are normalized, y grows downward.
import { LM } from '../src/geometry.js';

const NAMES = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'foot', 'ear'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// named: {shoulder:[x,y], ...} for `side`, or {left:{...}, right:{...}} for both sides.
// Points not given get visibility 0.1 so they never count as seen.
export function pose(named, side = 'left', vis = 1) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.1 }));
  const put = (s, pts) => {
    for (const n of NAMES) {
      if (pts[n]) lm[LM[s + cap(n)]] = { x: pts[n][0], y: pts[n][1], z: 0, visibility: vis };
    }
  };
  if (named.left || named.right) {
    if (named.left) put('left', named.left);
    if (named.right) put('right', named.right);
  } else {
    put(side, named);
  }
  return lm;
}

const rot = ([x, y], deg) => {
  const r = (deg * Math.PI) / 180;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
};

// Upper arm hangs from the shoulder, rotated `upperFromDown` degrees toward `forward` (+1 = +x).
// The forearm makes `elbowAngle` with the upper arm, bending toward `forward`.
export function armPoints({ shoulder, upper = 0.15, fore = 0.14, upperFromDown = 0, elbowAngle, forward = 1 }) {
  const a = (upperFromDown * Math.PI) / 180;
  const elbow = [shoulder[0] + upper * Math.sin(a) * forward, shoulder[1] + upper * Math.cos(a)];
  const u = [(shoulder[0] - elbow[0]) / upper, (shoulder[1] - elbow[1]) / upper];
  const d = rot(u, elbowAngle * forward);
  return { elbow, wrist: [elbow[0] + fore * d[0], elbow[1] + fore * d[1]] };
}

// Mirror a landmark array left-to-right: x -> 1 - x and left/right swapped.
export function mirror(lm) {
  const out = lm.map((p) => ({ ...p, x: 1 - p.x }));
  for (const n of NAMES) {
    const l = LM['left' + cap(n)];
    const r = LM['right' + cap(n)];
    [out[l], out[r]] = [out[r], out[l]];
  }
  return out;
}

// Linear keyframes -> value at time t (ms). keys: [[tMs, value], ...]
export function keyframes(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i];
      const [t0, v0] = keys[i - 1];
      if (t <= t1) return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
    }
    return keys[keys.length - 1][1];
  };
}

// Run frames at `fps` from 0 to endMs through `make(t) -> landmarks`, feeding analyzer.update.
export function run(analyzer, make, endMs, fps = 30) {
  const events = [];
  for (let t = 0; t <= endMs; t += 1000 / fps) events.push(...analyzer.update({ t, lm: make(t) }));
  events.push(...analyzer.finish());
  return events;
}
