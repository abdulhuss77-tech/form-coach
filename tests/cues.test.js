import test from 'node:test';
import assert from 'node:assert/strict';
import { createCues } from '../src/cues.js';

const F = (code, major = false) => ({ code, cue: `cue ${code}`, focus: code, major });
const rep = (index, faults = []) => ({ type: 'rep', rep: { index, faults, score: 0, concentricMs: 0, eccentricMs: 0 } });
const start = (index) => ({ type: 'start', index });
const fault = (index, f) => ({ type: 'fault', index, fault: f });

test('a mid-rep fault is said at once and the rep end stays quiet', () => {
  const c = createCues();
  c.handle(start(1));
  assert.equal(c.handle(fault(1, F('drift'))), 'cue drift');
  assert.equal(c.handle(rep(1, [F('drift')])), null);
});

test('only one cue per rep', () => {
  const c = createCues();
  c.handle(start(1));
  assert.equal(c.handle(fault(1, F('drift'))), 'cue drift');
  assert.equal(c.handle(fault(1, F('swing'))), null);
});

test('a range fault is said at rep end when nothing was said mid-rep', () => {
  const c = createCues();
  c.handle(start(1));
  assert.equal(c.handle(rep(1, [F('short', true)])), 'cue short');
});

test('a clean rep says its number', () => {
  const c = createCues();
  c.handle(start(1));
  assert.equal(c.handle(rep(1)), '1');
});

test('the same cue is not said on more than two reps in a row', () => {
  const c = createCues();
  const out = [];
  for (let i = 1; i <= 3; i++) {
    c.handle(start(i));
    out.push(c.handle(rep(i, [F('short', true)])));
  }
  assert.deepEqual(out, ['cue short', 'cue short', '3']);
});

test('a major fault outranks a minor one at rep end', () => {
  const c = createCues();
  c.handle(start(1));
  assert.equal(c.handle(rep(1, [F('fast'), F('short', true)])), 'cue short');
});

test('a suppressed cue gives way to the next fault', () => {
  const c = createCues();
  for (let i = 1; i <= 2; i++) {
    c.handle(start(i));
    c.handle(rep(i, [F('short', true)]));
  }
  c.handle(start(3));
  assert.equal(c.handle(rep(3, [F('short', true), F('fast')])), 'cue fast');
});

test('lost and found say nothing', () => {
  const c = createCues();
  assert.equal(c.handle({ type: 'lost' }), null);
  assert.equal(c.handle({ type: 'found' }), null);
});
