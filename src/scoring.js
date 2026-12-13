// Rep and set scoring.

export const MAJOR_POINTS = 25;
export const MINOR_POINTS = 10;

export function scoreRep(faults) {
  let s = 100;
  for (const f of faults) s -= f.major ? MAJOR_POINTS : MINOR_POINTS;
  return Math.max(0, s);
}

export function setScore(reps) {
  if (!reps.length) return 0;
  return Math.round(reps.reduce((s, r) => s + r.score, 0) / reps.length);
}

export function badge(score) {
  if (score >= 85) return 'good';
  if (score >= 65) return 'ok';
  return 'bad';
}

// Percent slower: the last rep's lifting half against the fastest of the first three.
export function fatigue(reps) {
  if (reps.length < 3) return null;
  const base = Math.min(...reps.slice(0, 3).map((r) => r.concentricMs));
  if (!base) return null;
  return Math.round(((reps[reps.length - 1].concentricMs - base) / base) * 100);
}
