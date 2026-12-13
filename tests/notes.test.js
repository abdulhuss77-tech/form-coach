import test from 'node:test';
import assert from 'node:assert/strict';
import { coachNotes } from '../src/notes.js';
import { byId } from '../src/exercises.js';

const curl = byId('curl');
const r = (score, faults = [], concentricMs = 1000) => ({ score, faults, concentricMs, eccentricMs: 1500 });
const set = (reps, score) => ({ id: 's', exerciseId: 'curl', date: '2026-12-12 10:00', score, reps });

test('notes for a clean set', () => {
  const s = set([r(100, [], 800), r(100, [], 850), r(90, ['fast'], 900)], 97);
  assert.deepEqual(coachNotes(s, null, curl), [
    'Best rep: #1, scored 100.',
    'Clean set: every rep scored 85 or more.',
    'Your speed held steady.',
  ]);
});

test('notes name the most common fault and what to focus on', () => {
  const s = set([r(100), r(90, ['elbow-drift']), r(90, ['elbow-drift']), r(75, ['not-top'])], 89);
  assert.deepEqual(coachNotes(s, null, curl), [
    'Best rep: #1, scored 100.',
    'Elbows drifted on 2 of 4 reps. Next set, focus on pinning your elbows to your sides.',
    'Your speed held steady.',
  ]);
});

test('notes call out slowing down', () => {
  const s = set([r(100, [], 1000), r(100, [], 900), r(100, [], 1100), r(100, [], 1300)], 100);
  assert.equal(coachNotes(s, null, curl)[2], 'You slowed down 44% by the last rep.');
});

test('notes compare with the last set of the same exercise', () => {
  const s = set([r(82), r(82)], 82);
  const notes = coachNotes(s, { score: 76 }, curl);
  assert.equal(notes[notes.length - 1], 'Set score 82, up 6 from your last bicep curl set.');
  assert.equal(coachNotes(s, { score: 90 }, curl).at(-1), 'Set score 82, down 8 from your last bicep curl set.');
  assert.equal(coachNotes(s, { score: 82 }, curl).at(-1), 'Set score 82, same as your last bicep curl set.');
});

test('notes for a set with no reps', () => {
  assert.deepEqual(coachNotes(set([], 0), null, curl), ['No reps counted. Check the set-up hint for where to put the phone, then try again.']);
});
