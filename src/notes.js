// Coach's notes: a few plain sentences built from the set's numbers. No AI service involved.

import { fatigue } from './scoring.js';

// code -> fault (with label and focus) for one exercise
export function faultIndex(exercise) {
  const all = [
    exercise.shortTurn,
    exercise.shortEnd,
    exercise.tempo?.fault,
    ...(exercise.checks || []).map((c) => c.fault),
    ...(exercise.endChecks || []).map((c) => c.fault),
  ].filter(Boolean);
  return new Map(all.map((f) => [f.code, f]));
}

export function coachNotes(set, prev, exercise) {
  const reps = set.reps;
  if (!reps.length) return ['No reps counted. Check the set-up hint for where to put the phone, then try again.'];
  const notes = [];

  let best = 0;
  reps.forEach((r, i) => { if (r.score > reps[best].score) best = i; });
  notes.push(`Best rep: #${best + 1}, scored ${reps[best].score}.`);

  if (reps.every((r) => r.score >= 85)) {
    notes.push('Clean set: every rep scored 85 or more.');
  } else {
    const known = faultIndex(exercise);
    const counts = new Map();
    for (const r of reps) for (const code of r.faults) counts.set(code, (counts.get(code) || 0) + 1);
    let top = null;
    for (const [code, n] of counts) {
      const f = known.get(code);
      if (!f) continue;
      if (!top || n > top.n || (n === top.n && f.major && !top.f.major)) top = { f, n };
    }
    if (top) notes.push(`${top.f.label} on ${top.n} of ${reps.length} reps. Next set, focus on ${top.f.focus}.`);
  }

  const slow = fatigue(reps);
  if (slow != null) notes.push(slow >= 20 ? `You slowed down ${slow}% by the last rep.` : 'Your speed held steady.');

  if (prev) {
    const d = set.score - prev.score;
    const name = exercise.name.toLowerCase();
    notes.push(d === 0
      ? `Set score ${set.score}, same as your last ${name} set.`
      : `Set score ${set.score}, ${d > 0 ? 'up' : 'down'} ${Math.abs(d)} from your last ${name} set.`);
  }
  return notes;
}
