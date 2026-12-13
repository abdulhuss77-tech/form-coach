// Geometry on MediaPipe pose landmarks (normalized, y grows downward).

export const LM = {
  nose: 0,
  leftEar: 7, rightEar: 8,
  leftShoulder: 11, rightShoulder: 12,
  leftElbow: 13, rightElbow: 14,
  leftWrist: 15, rightWrist: 16,
  leftHip: 23, rightHip: 24,
  leftKnee: 25, rightKnee: 26,
  leftAnkle: 27, rightAnkle: 28,
  leftFoot: 31, rightFoot: 32,
};

export const POINT_NAMES = ['shoulder', 'elbow', 'wrist', 'hip', 'knee', 'ankle', 'foot', 'ear'];

const DEG = 180 / Math.PI;
const key = (side, name) => side + name[0].toUpperCase() + name.slice(1);

// Angle at b formed by a-b-c, in degrees (0-180).
export function angle(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y;
  const v2x = c.x - b.x, v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (!n) return 0;
  const cos = Math.min(1, Math.max(-1, (v1x * v2x + v1y * v2y) / n));
  return Math.acos(cos) * DEG;
}

// Angle between the vector from->to and straight down (or straight up), in degrees.
export function angleFromVertical(from, to, up = false) {
  const dx = to.x - from.x;
  const dy = (to.y - from.y) * (up ? -1 : 1);
  const n = Math.hypot(dx, dy);
  if (!n) return 0;
  return Math.acos(Math.min(1, Math.max(-1, dy / n))) * DEG;
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function sidePoints(lm, side) {
  const P = {};
  for (const n of POINT_NAMES) P[n] = lm[LM[key(side, n)]];
  return P;
}

export function visibilityScore(lm, side, names) {
  if (!names.length) return 0;
  let s = 0;
  for (const n of names) s += lm[LM[key(side, n)]]?.visibility ?? 0;
  return s / names.length;
}

export function torsoLength(P) {
  return dist(P.shoulder, P.hip);
}

// Landmarks come as fractions of the frame's width and height, which are different lengths
// unless the frame is square. Rescale x so both axes share one unit (the frame height);
// otherwise every angle is skewed by the frame's shape.
export function squareUp(lm, width, height) {
  if (!width || !height) return lm;
  const k = width / height;
  return lm.map((p) => ({ ...p, x: p.x * k }));
}
