import test from 'node:test';
import assert from 'node:assert/strict';
import { createHistory, STORAGE_KEY } from '../src/history.js';

const memory = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const rec = (exerciseId, score) => ({ exerciseId, score, date: '2026-12-12 10:00', reps: [] });

test('add gives an id and list is newest first', () => {
  const h = createHistory(memory());
  const a = h.add(rec('curl', 80));
  const b = h.add(rec('bench', 70));
  assert.ok(a.id && b.id && a.id !== b.id);
  assert.deepEqual(h.list().map((s) => s.id), [b.id, a.id]);
});

test('history survives a reload from the same storage', () => {
  const st = memory();
  createHistory(st).add(rec('curl', 80));
  assert.equal(createHistory(st).list().length, 1);
});

test('last finds the previous set of an exercise, skipping one id', () => {
  const h = createHistory(memory());
  const a = h.add(rec('curl', 80));
  h.add(rec('bench', 70));
  const c = h.add(rec('curl', 85));
  assert.equal(h.last('curl').id, c.id);
  assert.equal(h.last('curl', c.id).id, a.id);
  assert.equal(h.last('deadlift'), null);
});

test('best is the highest scoring set of an exercise', () => {
  const h = createHistory(memory());
  h.add(rec('curl', 80));
  const b = h.add(rec('curl', 92));
  h.add(rec('curl', 85));
  assert.equal(h.best('curl').id, b.id);
  assert.equal(h.best('bench'), null);
});

test('storage that throws behaves as empty and add still works', () => {
  const bad = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  const h = createHistory(bad);
  assert.deepEqual(h.list(), []);
  const a = h.add(rec('curl', 80));
  assert.equal(a.score, 80);
  assert.equal(h.list().length, 1);
});

test('corrupt saved data is treated as empty', () => {
  const st = memory();
  st.setItem(STORAGE_KEY, '{not json');
  assert.deepEqual(createHistory(st).list(), []);
});

test('history keeps at most 500 sets', () => {
  const h = createHistory(memory());
  for (let i = 0; i < 505; i++) h.add(rec('curl', i % 100));
  assert.equal(h.list().length, 500);
});
