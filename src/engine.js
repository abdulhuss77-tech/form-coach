// Generic rep engine: turns a stream of pose frames into rep, fault and visibility events.
// Each exercise supplies a config (see src/exercises.js); progress p runs from 0 at the
// start position to 1 at the turnaround.

import { sidePoints, visibilityScore, torsoLength } from './geometry.js';
import { scoreRep } from './scoring.js';

const ARM = 0.25;        // at or below: in the start zone
const LEAVE = 0.3;       // above: a rep has started
const PARTIAL = 0.5;     // a rep must get at least this far to count
const END_TOL = 0.08;    // how close to the start/turn still counts as "there"
const RISE = 0.1;        // rise above the end minimum that closes a rep
const DIP = 0.4;         // drop from the turn that makes a turnaround short of the start a rep end
const SETTLE_MS = 400;   // ...or this long without a new minimum
const LOST_FRAMES = 10;  // bad frames in a row before "lost"
const VIS = 0.5;         // minimum landmark visibility
const SMOOTH = 0.5;      // EMA weight on the newest metric value
const TIME_TOL = 0.03;   // progress tolerance when timing the halves of a rep
const MAX_TRACE = 1800;  // ~60 s of frames at 30 fps

export function createAnalyzer(cfg) {
  const front = cfg.view === 'front';
  const checks = cfg.checks || [];
  const endChecks = cfg.endChecks || [];

  let state = 'idle';
  let side = 'left';
  let visL = 0;
  let visR = 0;
  let locked = false;
  let bad = 0;
  let lost = false;
  let count = 0;
  let m = null;
  let armedMin = Infinity;
  let tArmedMin = 0;
  let rep = null;
  let trace = []; // [t, p] since the start zone was last entered
  let baseP = null; // body position at the start of the next rep
  const pending = new Map(); // faults from `early` checks, seen before the rep formally started

  const seen = (P) => cfg.need.every((n) => (P[n]?.visibility ?? 0) >= VIS);

  function resolve(lm) {
    if (front) {
      const left = sidePoints(lm, 'left');
      const right = sidePoints(lm, 'right');
      return seen(left) && seen(right) ? { left, right } : null;
    }
    if (!locked) {
      visL += visibilityScore(lm, 'left', cfg.need);
      visR += visibilityScore(lm, 'right', cfg.need);
      side = visR > visL ? 'right' : 'left';
    }
    const P = sidePoints(lm, side);
    return seen(P) ? P : null;
  }

  const scaleOf = (P) => (front ? (torsoLength(P.left) + torsoLength(P.right)) / 2 : torsoLength(P));

  function addFault(f) {
    if (f && !rep.faults.has(f.code)) rep.faults.set(f.code, f);
  }

  function startRep(P, p, t, events) {
    locked = true;
    rep = {
      index: count + 1,
      faults: new Map(),
      base: baseP || P,
      scale: scaleOf(baseP || P) || 1,
      startMin: armedMin,
      maxP: p,
      valleyP: p,
      Pvalley: P,
      tValley: t,
      tTop: t,
      tLeave: t,
      Pturn: P,
      minEndP: Infinity,
      Pend: P,
      tEnd: t,
      state: {},
    };
    state = 'rep';
    events.push({ type: 'start', index: rep.index });
    for (const f of pending.values()) {
      addFault(f);
      events.push({ type: 'fault', index: rep.index, fault: f });
    }
    pending.clear();
  }

  // Timings from the recorded trace: when the rep left the start, reached and left the
  // turnaround, and arrived back at the end position (each within TIME_TOL of the extreme).
  function timings() {
    const tr = trace;
    let iTop = tr.findIndex(([, p]) => p >= rep.maxP - TIME_TOL);
    if (iTop < 0) iTop = tr.length - 1;
    let iLeave = iTop;
    for (let i = tr.length - 1; i >= iTop; i--) if (tr[i][1] >= rep.maxP - TIME_TOL) { iLeave = i; break; }
    let i0 = 0;
    for (let i = iTop; i >= 0; i--) if (tr[i][1] <= rep.startMin + TIME_TOL) { i0 = i; break; }
    let iEnd = tr.length - 1;
    for (let i = iLeave; i < tr.length; i++) if (tr[i][1] <= rep.minEndP + TIME_TOL) { iEnd = i; break; }
    return { t0: tr[i0][0], tTop: tr[iTop][0], tLeave: tr[iLeave][0], tEnd: tr[iEnd][0], iEnd };
  }

  function finalize(events) {
    if (rep.maxP < 1 - END_TOL) addFault(cfg.shortTurn);
    if (rep.minEndP > END_TOL) addFault(cfg.shortEnd);
    const tm = timings();
    const out = tm.tTop - tm.t0;
    const back = tm.tEnd - tm.tLeave;
    const concentricMs = Math.round(cfg.concentric === 'back' ? back : out);
    const eccentricMs = Math.round(cfg.concentric === 'back' ? out : back);
    if (cfg.tempo && eccentricMs < cfg.tempo.minMs) addFault(cfg.tempo.fault);
    const stats = { maxP: rep.maxP, minEndP: rep.minEndP, Pturn: rep.Pturn, base: rep.base, scale: rep.scale, state: rep.state };
    for (const c of endChecks) if (!rep.faults.has(c.fault.code) && c.test(stats)) addFault(c.fault);
    const faults = [...rep.faults.values()];
    count += 1;
    events.push({ type: 'rep', rep: { index: rep.index, faults, score: scoreRep(faults), concentricMs, eccentricMs } });
    armedMin = rep.minEndP;
    tArmedMin = tm.tEnd;
    baseP = rep.Pend;
    trace = trace.slice(tm.iEnd);
    rep = null;
    state = 'armed';
  }

  function update(frame) {
    const events = [];
    const t = frame.t;
    const P = resolve(frame.lm);
    if (!P) {
      bad += 1;
      if (bad >= LOST_FRAMES && !lost) {
        lost = true;
        m = null;
        events.push({ type: 'lost' });
      }
      if (state === 'settle' && t - rep.tEnd >= SETTLE_MS) finalize(events);
      return events;
    }
    bad = 0;
    if (lost) {
      lost = false;
      events.push({ type: 'found' });
    }

    const raw = cfg.metric(P);
    if (raw == null || Number.isNaN(raw)) return events;
    m = m == null ? raw : m + SMOOTH * (raw - m);
    const p = (m - cfg.startVal) / (cfg.turnVal - cfg.startVal);
    trace.push([t, p]);
    if (trace.length > MAX_TRACE) trace = trace.slice(-MAX_TRACE);

    if (state === 'idle') {
      if (p <= ARM) {
        state = 'armed';
        armedMin = p;
        tArmedMin = t;
        baseP = P;
        trace = [[t, p]];
      }
      return events;
    }

    if (state === 'armed') {
      if (p < armedMin) armedMin = p;
      if (p <= armedMin + TIME_TOL) {
        tArmedMin = t;
        baseP = P;
        pending.clear();
      } else if (baseP) {
        const ctx = { scale: scaleOf(baseP) || 1, p, t, state: {} };
        for (const c of checks) {
          if (c.early && !pending.has(c.fault.code) && c.test(P, baseP, ctx)) pending.set(c.fault.code, c.fault);
        }
      }
      if (p > LEAVE) startRep(P, p, t, events);
      else return events;
    }

    if (state === 'rep') {
      if (p > rep.maxP) {
        if (p > rep.maxP + 0.03) rep.tTop = t;
        rep.maxP = p;
        rep.Pturn = P;
      }
      if (p >= rep.maxP || p < rep.valleyP) {
        rep.valleyP = p;
        rep.Pvalley = P;
        rep.tValley = t;
      }
      // Came well back down but turned around before reaching the start: the rep ended at
      // that low point (flagged short of the end) and the next one is already under way.
      if (rep.maxP >= PARTIAL && rep.valleyP <= rep.maxP - DIP && p >= rep.valleyP + RISE) {
        rep.minEndP = rep.valleyP;
        rep.Pend = rep.Pvalley;
        rep.tEnd = rep.tValley;
        finalize(events);
        startRep(P, p, t, events);
        return events;
      }
      if (p >= rep.maxP - END_TOL) rep.tLeave = t;
      const ctx = { scale: rep.scale, p, t, state: rep.state };
      for (const c of checks) {
        if (rep.faults.has(c.fault.code)) continue;
        if (c.test(P, rep.base, ctx)) {
          addFault(c.fault);
          events.push({ type: 'fault', index: rep.index, fault: c.fault });
        }
      }
      if (p <= ARM) {
        if (rep.maxP < PARTIAL) {
          rep = null;
          state = 'armed';
          armedMin = p;
          tArmedMin = t;
          baseP = P;
        } else {
          state = 'settle';
          rep.minEndP = p;
          rep.Pend = P;
          rep.tEnd = t;
        }
      }
      return events;
    }

    if (state === 'settle') {
      if (p < rep.minEndP) {
        if (p < rep.minEndP - 0.02) rep.tEnd = t;
        rep.minEndP = p;
        rep.Pend = P;
      }
      if (p > rep.minEndP + RISE || t - rep.tEnd >= SETTLE_MS) {
        finalize(events);
        if (p > LEAVE) startRep(P, p, t, events);
      }
    }
    return events;
  }

  function finish() {
    const events = [];
    if (state === 'settle') finalize(events);
    return events;
  }

  return {
    update,
    finish,
    get side() {
      return front ? 'both' : side;
    },
    get count() {
      return count;
    },
  };
}
