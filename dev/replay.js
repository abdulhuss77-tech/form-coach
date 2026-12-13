// Dev-only helper: replays a video frame by frame through body tracking and the rep engine.
// Used to check real footage without depending on the screen refreshing. Not part of the app.

import { loadPose } from '../src/pose.js';
import { createAnalyzer } from '../src/engine.js';
import { byId } from '../src/exercises.js';
import { sidePoints, squareUp } from '../src/geometry.js';

export async function replay(url, exerciseId, fps = 30) {
  const ex = byId(exerciseId);
  const pose = await loadPose();
  const blob = await (await fetch(url)).blob();
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.src = URL.createObjectURL(blob);
  await new Promise((r) => { video.onloadeddata = r; });
  const analyzer = createAnalyzer(ex);
  const events = [];
  const trace = [];
  let lastT = 0;
  for (let t = 0; t < video.duration; t += 1 / fps) {
    video.currentTime = t;
    await new Promise((r) => { video.onseeked = r; });
    const ms = Math.round(t * 1000);
    const raw = pose.detect(video, ms + 1);
    const lm = raw && squareUp(raw, video.videoWidth, video.videoHeight);
    const frame = { t: ms, lm: lm || Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 })) };
    if (lm && trace.length % 3 === 0 || !lm) {
      const side = analyzer.side || 'left';
      const P = sidePoints(frame.lm, side);
      const m = lm ? ex.metric(ex.view === 'front' ? { left: sidePoints(lm, 'left'), right: sidePoints(lm, 'right') } : P) : null;
      trace.push(`${(ms / 1000).toFixed(1)}:${m == null || Number.isNaN(m) ? '-' : Math.round(m)}`);
    } else trace.push(null);
    for (const ev of analyzer.update(frame)) events.push({ ...ev, t: ms });
    lastT = ms;
  }
  for (const ev of analyzer.finish()) events.push({ ...ev, t: lastT });
  URL.revokeObjectURL(video.src);
  return {
    size: `${video.videoWidth}x${video.videoHeight}`,
    duration: video.duration,
    side: analyzer.side,
    count: analyzer.count,
    events: events.map((e) => `${(e.t / 1000).toFixed(1)} ${e.type}${e.fault ? ' ' + e.fault.code : ''}${e.rep ? ` #${e.rep.index} score ${e.rep.score} [${e.rep.faults.map((f) => f.code)}] up ${e.rep.concentricMs} down ${e.rep.eccentricMs}` : ''}`),
    angles: trace.filter(Boolean).join(' '),
  };
}
