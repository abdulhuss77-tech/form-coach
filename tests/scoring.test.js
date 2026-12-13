import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreRep } from '../src/scoring.js';

const major = { code: 'a', major: true };
const minor = { code: 'b', major: false };

test('scoreRep takes 25 per major and 10 per minor', () => {
  assert.equal(scoreRep([]), 100);
  assert.equal(scoreRep([major, minor]), 65);
});

test('scoreRep never goes below 0', () => {
  assert.equal(scoreRep([major, major, major, major, major]), 0);
});

import { setScore, badge, fatigue } from '../src/scoring.js';

test('setScore is the rounded average', () => {
  assert.equal(setScore([{ score: 100 }, { score: 65 }]), 83);
  assert.equal(setScore([]), 0);
});

test('badge bands', () => {
  assert.equal(badge(85), 'good');
  assert.equal(badge(84), 'ok');
  assert.equal(badge(65), 'ok');
  assert.equal(badge(64), 'bad');
});

test('fatigue compares the last rep with the fastest of the first three', () => {
  const r = (ms) => ({ concentricMs: ms });
  assert.equal(fatigue([r(1000), r(900), r(1100), r(1300)]), 44);
  assert.equal(fatigue([r(1000), r(900)]), null);
});
