// Form Coach app: screens, camera loop and wiring (browser only).

import { EXERCISES, byId } from './exercises.js';
import { createAnalyzer } from './engine.js';
import { createCues } from './cues.js';
import { setScore, badge } from './scoring.js';
import { coachNotes, faultIndex } from './notes.js';
import { createHistory } from './history.js';
import { sidePoints, squareUp } from './geometry.js';
import { loadPose, BONES } from './pose.js';
import { startCamera, openFile } from './camera.js';
import { createSpeaker } from './speech.js';
import { keepAwake } from './wakelock.js';

{
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v;
      else if (k === 'style') n.style.cssText = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (v != null && v !== false) n.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid instanceof Node ? kid : String(kid));
    return n;
  };

  const SCREENS = ['home', 'session', 'summary', 'history'];
  const VIS = 0.5;
  const BLANK = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0 }));
  const END_AFTER_MS = 8000;
  const FIRST_REP_MS = 30000;
  const WAIT_MS = 60000;

  const video = $('video');
  const canvas = $('overlay');
  const ctx2d = canvas.getContext('2d');
  const speaker = createSpeaker();
  const store = createHistory((() => { try { return window.localStorage; } catch { return null; } })());

  let screen = 'home';
  let ex = null;
  let pose = null;
  let stopSource = null;
  let facing = 'user';
  let fromFile = false;
  let raf = 0;
  let lastVideoTime = -1;
  let mode = 'setup'; // setup | waiting | countdown | live | done
  let analyzer = null;
  let cues = null;
  let reps = [];
  let setStartT = null;
  let lastActT = null;
  let lastT = 0;
  let inFrameSince = 0;
  let waitStart = 0;
  let awake = null;
  let timers = [];
  let cueTimer = 0;
  let restTimer = 0;
  let sourceError = '';
  let sourceRun = 0;
  const FILE_FPS = 15;

  // ------------------------------------------------------------ navigation
  function show(name, title) {
    for (const s of SCREENS) $(s).hidden = s !== name;
    if (screen === 'home' && name !== 'home') window.history.pushState({ s: name }, '');
    screen = name;
    $('title').textContent = title || 'Form Coach';
    $('back').hidden = name === 'home';
    $('toHistory').hidden = name !== 'home';
    window.scrollTo(0, 0);
  }

  function goHome() {
    stopSession();
    clearInterval(restTimer);
    show('home');
    renderHome();
  }

  $('back').addEventListener('click', () => window.history.back());
  window.addEventListener('popstate', () => { if (screen !== 'home') goHome(); });
  $('toHistory').addEventListener('click', renderHistory);

  // ------------------------------------------------------------ home
  function renderHome() {
    const grid = $('grid');
    grid.replaceChildren(...EXERCISES.map((e) => {
      const best = store.best(e.id);
      return el('button', { class: 'card', type: 'button', onclick: () => openExercise(e) },
        el('b', {}, e.name),
        el('span', {}, e.view === 'front' ? 'Face the phone' : 'Side view'),
        best ? el('span', { class: 'best' }, `Best ${best.score}`) : null);
    }));
  }

  // ------------------------------------------------------------ session
  function status(text, onTap) {
    const s = $('status');
    s.hidden = !text;
    s.textContent = text || '';
    s.onclick = onTap || null;
    s.disabled = !onTap;
  }

  async function openExercise(e) {
    ex = e;
    fromFile = false;
    show('session', e.name);
    $('hint').textContent = e.hint;
    enterSetup();
    await startSource();
    ensurePose();
  }

  function ensurePose() {
    if (pose) { showSourceError(); updateStart(); return; }
    status('Loading body tracking… the first time needs internet (about 20 MB).');
    loadPose()
      .then((p) => { pose = p; showSourceError(); updateStart(); })
      .catch(() => status("Couldn't load body tracking. Check your connection, then tap here to retry.", ensurePose));
  }

  function showSourceError() {
    if (!sourceError) status('');
    else if (fromFile) status(sourceError);
    else status(sourceError, () => startSource());
  }

  function updateStart() {
    $('start').disabled = !(pose && video.readyState >= 2);
  }

  function enterSetup() {
    clearTimers();
    mode = 'setup';
    $('setupPanel').hidden = false;
    $('livePanel').hidden = true;
    $('countBox').hidden = true;
    $('lastScore').hidden = true;
    $('countdown').hidden = true;
    hideCue();
    inFrameSince = 0;
    setReady(false);
  }

  async function startSource(file) {
    stopVideo();
    sourceError = '';
    const run = sourceRun;
    try {
      const stop = file ? await openFile(video, file) : await startCamera(video, facing);
      if (run !== sourceRun) {
        stop(); // the person left while the camera or file was still opening
        return false;
      }
      stopSource = stop;
    } catch (err) {
      if (run !== sourceRun) return false;
      sourceError = file
        ? "Couldn't play that video. Try another clip."
        : "Can't open the camera. Allow camera access for this site, then tap here. Or use a video.";
      showSourceError();
      return false;
    }
    if (pose) status('');
    $('stage').classList.toggle('mirror', !file && facing === 'user');
    sizeStage();
    lastVideoTime = -1;
    cancelAnimationFrame(raf);
    if (!file) raf = requestAnimationFrame(loop);
    updateStart();
    return true;
  }

  function stopVideo() {
    cancelAnimationFrame(raf);
    sourceRun += 1;
    if (stopSource) stopSource();
    stopSource = null;
  }

  function sizeStage() {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const maxH = window.innerHeight * (mode === 'live' ? 0.74 : 0.56);
    $('stage').style.maxWidth = `${Math.round((maxH * w) / h)}px`;
  }
  video.addEventListener('loadedmetadata', () => { sizeStage(); updateStart(); });
  window.addEventListener('resize', sizeStage);

  function stopSession() {
    clearTimers();
    hideCue();
    stopVideo();
    awake?.release();
    awake = null;
    mode = 'setup';
  }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  // ------------------------------------------------------------ frame loop
  function loop() {
    raf = requestAnimationFrame(loop);
    if (!pose || video.readyState < 2) return;
    const vt = video.currentTime;
    if (vt === lastVideoTime) return;
    lastVideoTime = vt;
    const now = performance.now();
    let lm = null;
    try {
      lm = pose.detect(video, now);
    } catch (err) {
      console.error(err);
      return;
    }
    draw(lm);
    onFrame(lm, now);
  }

  // Video files: step through at FILE_FPS, waiting for each frame, then end the set.
  async function stepFile() {
    const run = sourceRun;
    const total = video.duration;
    for (let t = 0; t < total; t += 1 / FILE_FPS) {
      if (run !== sourceRun || mode !== 'live') return;
      video.currentTime = t;
      await new Promise((r) => video.addEventListener('seeked', r, { once: true }));
      if (run !== sourceRun || mode !== 'live') return;
      let lm = null;
      try {
        lm = pose.detect(video, performance.now());
      } catch (err) {
        console.error(err);
      }
      draw(lm);
      onFrame(lm, t * 1000);
      status(`Checking your video… ${Math.round((t / total) * 100)}%`);
    }
    if (run === sourceRun && mode === 'live') endSet();
  }

  function neededSides(lm) {
    if (!lm) return false;
    const ok = (side) => {
      const P = sidePoints(lm, side);
      return ex.need.every((n) => (P[n]?.visibility ?? 0) >= VIS);
    };
    return ex.view === 'front' ? ok('left') && ok('right') : ok('left') || ok('right');
  }

  function setReady(on) {
    $('readyDot').classList.toggle('on', on);
    $('readyText').textContent = on ? "You're in frame" : 'Not in frame yet';
  }

  function onFrame(lm, t) {
    lastT = t;
    const inFrame = neededSides(lm);
    if (mode === 'setup') {
      setReady(inFrame);
      return;
    }
    if (mode === 'waiting') {
      if (!inFrame) inFrameSince = 0;
      else if (!inFrameSince) inFrameSince = t;
      if (inFrameSince && t - inFrameSince >= 1000) startCountdown();
      else if (performance.now() - waitStart > WAIT_MS) {
        speaker.say("Couldn't see you. Check the set-up hint.");
        backToSetup();
      }
      return;
    }
    if (mode !== 'live') return;
    if (setStartT == null) { setStartT = t; lastActT = t; }
    handle(analyzer.update({ t, lm: lm ? squareUp(lm, video.videoWidth, video.videoHeight) : BLANK }), t);
    const idle = reps.length ? t - lastActT > END_AFTER_MS : t - setStartT > FIRST_REP_MS;
    if (idle && !fromFile) endSet();
  }

  function draw(lm) {
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);
    if (!lm) return;
    const w = canvas.width;
    const h = canvas.height;
    const lw = Math.max(3, w / 180);
    const seen = (i) => (lm[i]?.visibility ?? 0) >= VIS;
    ctx2d.lineWidth = lw;
    ctx2d.lineCap = 'round';
    ctx2d.strokeStyle = 'rgba(255,255,255,0.85)';
    for (const [a, b] of BONES) {
      if (!seen(a) || !seen(b)) continue;
      ctx2d.beginPath();
      ctx2d.moveTo(lm[a].x * w, lm[a].y * h);
      ctx2d.lineTo(lm[b].x * w, lm[b].y * h);
      ctx2d.stroke();
    }
    ctx2d.fillStyle = '#ff6a3d';
    for (const i of new Set(BONES.flat())) {
      if (!seen(i)) continue;
      ctx2d.beginPath();
      ctx2d.arc(lm[i].x * w, lm[i].y * h, lw * 1.4, 0, Math.PI * 2);
      ctx2d.fill();
    }
  }

  // ------------------------------------------------------------ starting a set
  $('start').addEventListener('click', async () => {
    speaker.unlock();
    mode = 'waiting';
    waitStart = performance.now();
    inFrameSince = 0;
    $('setupPanel').hidden = true;
    $('livePanel').hidden = false;
    $('stop').textContent = 'Cancel';
    showCue('Get into position', '', true);
    speaker.say('Get into position');
    const lock = await keepAwake();
    if (mode === 'setup' || screen !== 'session') {
      lock.release(); // cancelled before the screen lock arrived
      return;
    }
    awake?.release();
    awake = lock;
    $('tip').hidden = lock.ok;
  });

  function startCountdown() {
    mode = 'countdown';
    hideCue();
    const box = $('countdown');
    const steps = ['3', '2', '1'];
    steps.forEach((n, i) => timers.push(setTimeout(() => {
      box.hidden = false;
      box.textContent = n;
      speaker.say(n);
    }, i * 1000)));
    timers.push(setTimeout(() => {
      box.hidden = true;
      speaker.say('Go');
      goLive();
    }, steps.length * 1000));
  }

  function goLive() {
    mode = 'live';
    analyzer = createAnalyzer(ex);
    cues = createCues();
    reps = [];
    setStartT = null;
    lastActT = null;
    $('reps').textContent = '0';
    $('countBox').hidden = false;
    $('lastScore').hidden = true;
    $('stop').textContent = 'Stop';
    $('setupPanel').hidden = true;
    $('livePanel').hidden = false;
    sizeStage();
  }

  function backToSetup() {
    awake?.release();
    awake = null;
    enterSetup();
    sizeStage();
  }

  $('stop').addEventListener('click', () => {
    if (mode === 'live') endSet();
    else backToSetup();
  });

  $('mute').addEventListener('click', () => {
    speaker.muted = !speaker.muted;
    $('mute').textContent = speaker.muted ? 'Unmute' : 'Mute';
  });

  $('flip').addEventListener('click', async () => {
    facing = facing === 'user' ? 'environment' : 'user';
    await startSource();
  });

  $('file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    speaker.unlock();
    fromFile = true;
    enterSetup();
    if (!(await startSource(file))) return;
    const run = sourceRun;
    if (!pose) {
      status('Loading body tracking…');
      pose = await loadPose().catch(() => null);
    }
    if (run !== sourceRun) return; // left the screen while it loaded
    if (!pose) {
      status("Couldn't load body tracking. Check your connection and try again.");
      return;
    }
    goLive();
    stepFile();
  });

  // ------------------------------------------------------------ during a set
  function handle(events, t) {
    for (const ev of events) {
      const say = cues.handle(ev);
      if (say) speaker.say(say);
      if (ev.type === 'start') lastActT = t;
      else if (ev.type === 'fault') {
        if (say) showCue(ev.fault.cue, 'warn');
      } else if (ev.type === 'rep') {
        reps.push(ev.rep);
        lastActT = t;
        $('reps').textContent = String(reps.length);
        const b = $('lastScore');
        b.hidden = false;
        b.className = `badge ${badge(ev.rep.score)}`;
        b.textContent = String(ev.rep.score);
        if (say && ev.rep.faults.length) showCue(say, 'warn');
        else if (!ev.rep.faults.length) showCue('Good rep', 'goodcue');
      } else if (ev.type === 'lost') {
        showCue('Step back into view', '', true);
      } else if (ev.type === 'found') {
        hideCue();
      }
    }
  }

  function showCue(text, kind, sticky = false) {
    const c = $('cue');
    clearTimeout(cueTimer);
    c.hidden = false;
    c.className = `cue ${kind}`;
    c.textContent = text;
    if (!sticky) cueTimer = setTimeout(hideCue, 2200);
  }

  function hideCue() {
    clearTimeout(cueTimer);
    $('cue').hidden = true;
  }

  function endSet() {
    if (mode !== 'live') return;
    handle(analyzer.finish(), lastT);
    mode = 'done';
    const exercise = ex;
    stopSession();
    const score = setScore(reps);
    const record = {
      exerciseId: exercise.id,
      ts: Date.now(),
      date: new Date().toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
      score,
      reps: reps.map((r) => ({ score: r.score, faults: r.faults.map((f) => f.code), concentricMs: r.concentricMs, eccentricMs: r.eccentricMs })),
    };
    let prev = null;
    let saved = record;
    if (reps.length) {
      prev = store.last(exercise.id);
      saved = store.add(record);
      speaker.say(`Set done. ${reps.length} ${reps.length === 1 ? 'rep' : 'reps'}. Score ${score}.`);
    } else {
      speaker.say('No reps counted.');
    }
    showSummary(saved, prev, exercise);
  }

  // ------------------------------------------------------------ summary
  function showSummary(set, prev, exercise) {
    ex = exercise;
    clearInterval(restTimer);
    $('restClock').hidden = true;
    show('summary', 'Set summary');
    const big = $('sumScore');
    big.textContent = String(set.score);
    big.className = `big ${badge(set.score)}`;
    $('sumTitle').textContent = exercise.name;
    $('sumMeta').textContent = `${set.reps.length} ${set.reps.length === 1 ? 'rep' : 'reps'} · ${set.date}`;
    const known = faultIndex(exercise);
    $('repList').replaceChildren(...set.reps.map((r, i) => {
      const labels = r.faults.map((c) => known.get(c)?.label || c).join(', ');
      const secs = r.concentricMs ? ` · ${(r.concentricMs / 1000).toFixed(1)} s up` : '';
      return el('li', { class: 'rep' },
        el('span', { class: 'n' }, `#${i + 1}`),
        el('span', { class: 'bar' }, el('i', { class: badge(r.score), style: `width:${Math.max(4, r.score)}%` })),
        el('b', {}, String(r.score)),
        el('span', { class: 'f' }, (labels || 'Clean') + secs));
    }));
    $('notes').replaceChildren(...coachNotes(set, prev, exercise).map((n) => el('li', {}, n)));
  }

  for (const b of document.querySelectorAll('[data-rest]')) {
    b.addEventListener('click', () => {
      speaker.unlock();
      clearInterval(restTimer);
      const end = Date.now() + Number(b.dataset.rest) * 1000;
      const clock = $('restClock');
      clock.hidden = false;
      const tick = () => {
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (left === 0) {
          clearInterval(restTimer);
          clock.textContent = 'Rest over';
          speaker.say('Rest over');
          navigator.vibrate?.(400);
        }
      };
      tick();
      restTimer = setInterval(tick, 250);
    });
  }

  $('again').addEventListener('click', () => {
    clearInterval(restTimer);
    openExercise(ex);
  });
  $('done').addEventListener('click', () => window.history.back());

  // ------------------------------------------------------------ history
  function renderHistory() {
    show('history', 'History');
    const sets = store.list();
    $('histEmpty').hidden = sets.length > 0;
    $('histList').replaceChildren(...sets.map((s, i) => {
      const exercise = byId(s.exerciseId);
      if (!exercise) return null;
      const isBest = store.best(s.exerciseId)?.id === s.id;
      const prev = sets.slice(i + 1).find((o) => o.exerciseId === s.exerciseId) || null;
      return el('li', {},
        el('button', { type: 'button', onclick: () => showSummary(s, prev, exercise) },
          el('span', { class: 'what' },
            el('b', {}, exercise.name, isBest ? el('span', { class: 'pb' }, 'PB') : null),
            el('small', {}, `${s.reps.length} ${s.reps.length === 1 ? 'rep' : 'reps'} · ${s.date}`)),
          el('span', { class: `badge ${badge(s.score)}` }, String(s.score))));
    }));
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'live' && !fromFile) endSet();
  });

  renderHome();

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
