import test from 'node:test';
import assert from 'node:assert/strict';
import { LM, angle, angleFromVertical, dist, sidePoints, visibilityScore, torsoLength, squareUp } from '../src/geometry.js';
import { pose, armPoints, mirror } from './synth.js';

const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('angle is 90 for a right angle', () => {
  near(angle({ x: 1, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 1 }), 90);
});

test('angle is 180 for a straight line', () => {
  near(angle({ x: -1, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 0 }), 180);
});

test('angleFromVertical is 0 straight below and 90 level', () => {
  near(angleFromVertical({ x: 0, y: 0 }, { x: 0, y: 1 }), 0);
  near(angleFromVertical({ x: 0, y: 0 }, { x: 1, y: 0 }), 90);
  near(angleFromVertical({ x: 0, y: 0 }, { x: 0, y: -1 }, true), 0);
});

test('dist is euclidean', () => {
  near(dist({ x: 0, y: 0 }, { x: 3, y: 4 }), 5, 1e-9);
});

test('sidePoints picks the landmarks for one side', () => {
  const lm = pose({ shoulder: [0.1, 0.2], hip: [0.1, 0.5] }, 'right');
  const P = sidePoints(lm, 'right');
  assert.equal(P.shoulder.x, 0.1);
  assert.equal(P.hip.y, 0.5);
  assert.equal(lm[LM.rightShoulder].x, 0.1);
});

test('visibilityScore averages the named points', () => {
  const lm = pose({ shoulder: [0.1, 0.2], hip: [0.1, 0.5] }, 'left', 0.8);
  near(visibilityScore(lm, 'left', ['shoulder', 'hip']), 0.8, 1e-9);
  assert.ok(visibilityScore(lm, 'right', ['shoulder', 'hip']) < 0.5);
});

test('torsoLength is the shoulder to hip distance', () => {
  near(torsoLength({ shoulder: { x: 0, y: 0.2 }, hip: { x: 0, y: 0.5 } }), 0.3, 1e-9);
});

test('armPoints builds the requested elbow angle', () => {
  for (const a of [40, 90, 150, 175]) {
    const { elbow, wrist } = armPoints({ shoulder: [0.5, 0.3], elbowAngle: a });
    near(angle({ x: 0.5, y: 0.3 }, { x: elbow[0], y: elbow[1] }, { x: wrist[0], y: wrist[1] }), a);
  }
});

test('mirror flips x and swaps sides', () => {
  const lm = pose({ shoulder: [0.2, 0.3] }, 'left');
  const m = mirror(lm);
  near(m[LM.rightShoulder].x, 0.8, 1e-9);
  assert.equal(m[LM.rightShoulder].y, 0.3);
});

test('squareUp puts x and y in the same units so angles match the picture', () => {
  // 1280x720 frame, pixel points forming a 45 degree angle at b
  const px = (x, y) => ({ x: x / 1280, y: y / 720, z: 0, visibility: 0.9 });
  const lm = [px(640, 100), px(640, 400), px(940, 100)];
  assert.ok(Math.abs(angle(lm[0], lm[1], lm[2]) - 45) > 10); // raw fractions are skewed
  const sq = squareUp(lm, 1280, 720);
  assert.ok(Math.abs(angle(sq[0], sq[1], sq[2]) - 45) < 0.01);
  assert.equal(sq[2].visibility, 0.9);
  assert.equal(sq[2].y, lm[2].y);
  assert.equal(squareUp(lm, 0, 0), lm); // size unknown: unchanged
});
