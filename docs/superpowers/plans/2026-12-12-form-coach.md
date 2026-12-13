# Form Coach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone web app (PWA) that watches a lifting set live through the camera, counts and scores reps, speaks form cues, and keeps a history.

**Architecture:** A static site with no build step. Pure-logic modules (geometry, rep engine, exercise rules, scoring, cues, notes, history) take body landmarks in and return events. They have no DOM and are unit-tested in Node. Thin browser modules (pose, camera, speech, wake lock, app UI) feed MediaPipe landmarks from the camera or a video file into the engine and render screens.

**Tech Stack:** HTML/CSS/vanilla JS ES modules; MediaPipe Tasks Vision `@mediapipe/tasks-vision@1.2.3` (PoseLandmarker, lite float16 model) from jsDelivr/Google storage; Web Speech API; Screen Wake Lock API; Service Worker + Web App Manifest; Node 26 `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-12-form-coach-design.md`

## Global Constraints

- Seven exercises: deadlift, bench press, lateral raise, bicep curl, triceps pushdown, overhead triceps extension, skull crusher.
- No paid services, no accounts inside the app, no network calls except loading the library and model files (cached after the first load).
- Video never leaves the phone and is never saved; history stores numbers only.
- Scoring: rep starts at 100; major fault −25; minor fault −10; floor 0; set score = rounded average; badge 85+ good, 65–84 ok, below 65 bad.
- Cues: at most one per rep; say a fault cue immediately; otherwise say the rep number at rep end; never the same cue on more than 2 reps in a row.
- Set ends on Stop, after 8 s without a rep, or after 30 s before the first rep.
- Must work in iOS Safari and Android Chrome. Speech is unlocked by the Start tap. HTTPS hosting (GitHub Pages).
- MediaPipe URLs: module `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/vision_bundle.mjs`, wasm base `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm`, model `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`.

## Review Focus

1. Joints drop out of view mid-set (low visibility): no phantom reps; a `lost` event fires once, and `found` fires when they return. Test is in Task 2.
2. Jitter near thresholds: ±5° noise on one clean rep gives exactly 1 rep, and small wobbles in the start position give 0 reps. Test is in Task 2.
3. A long hold at the top (a squeeze) or very slow reps still count as 1 rep, with no tempo fault. Test is in Task 2.
4. Storage unavailable or corrupt (private mode, bad JSON): history behaves as empty and the app still runs. Test is in Task 5.
5. The other side faces the camera (mirrored x): same reps and faults. Test is in Task 4.

---

## File Structure

```
form-coach/
  package.json              {"type":"module","scripts":{"test":"node --test tests/"}}
  index.html                app shell: all screens as <section>s
  styles.css
  manifest.webmanifest
  sw.js                     service worker (shell + runtime cache)
  icons/                    icon-192.png, icon-512.png, apple-touch-icon.png
  scripts/make-icons.mjs    writes the PNG icons (no dependencies)
  src/geometry.js           angles, distances, side choice, named points
  src/engine.js             generic rep state machine → events
  src/exercises.js          the seven exercise configs
  src/scoring.js            rep/set score, badge, fatigue
  src/cues.js               what to say for each event
  src/notes.js              Coach's notes sentences
  src/history.js            saved sets, last set, personal best
  src/pose.js               MediaPipe wrapper (browser only)
  src/camera.js             camera stream / video file source (browser only)
  src/speech.js             speechSynthesis wrapper (browser only)
  src/wakelock.js           keep screen awake (browser only)
  src/app.js                screens and wiring (browser only)
  tests/synth.js            synthetic landmark builder
  tests/*.test.js
```

## Shared data shapes (used by every task)

- `Landmark = {x, y, z, visibility}`, normalized 0–1, with y growing downwards. `Frame = {t: ms, lm: Landmark[33]}`.
- Named points `P = {shoulder, elbow, wrist, hip, knee, ankle, foot, ear}` for one side. For `view: 'front'`, `P = {left: P, right: P}`.
- `Fault = {code, cue, focus, major}`. `focus` is the "next set, focus on…" phrase used in the notes.
- `Rep = {index, faults: Fault[], score, concentricMs, eccentricMs}`.
- Events: `{type:'start', index}`, `{type:'fault', index, fault}`, `{type:'rep', rep}`, `{type:'lost'}`, `{type:'found'}`.
- `SetRecord = {id, exerciseId, date (local ISO-like string), score, reps: [{score, faults: [code], concentricMs, eccentricMs}]}`.

---

### Task 1: Project skeleton and geometry

**Files:** Create `package.json`, `src/geometry.js`, `tests/synth.js`, `tests/geometry.test.js`

**Interfaces – Produces:**
- `LM` — map of MediaPipe indices: nose 0, leftEar 7, rightEar 8, leftShoulder 11, rightShoulder 12, leftElbow 13, rightElbow 14, leftWrist 15, rightWrist 16, leftHip 23, rightHip 24, leftKnee 25, rightKnee 26, leftAnkle 27, rightAnkle 28, leftFoot 31, rightFoot 32.
- `angle(a, b, c) -> degrees` (angle at b, 0–180).
- `angleFromVertical(from, to, up = false) -> degrees`: angle between vector from→to and straight down (or straight up if `up`).
- `dist(a, b) -> number`.
- `sidePoints(lm, side: 'left'|'right') -> P`.
- `visibilityScore(lm, side, names: string[]) -> number` (mean visibility).
- `torsoLength(P) -> number` (shoulder–hip distance).
- tests/synth.js: `pose(named: {[pointName]: [x, y]}, side='left', vis=1) -> Landmark[33]`, `armPoints({shoulder:[x,y], upper=0.15, fore=0.14, upperFromDown=0, elbowAngle, forward=1}) -> {elbow:[x,y], wrist:[x,y]}`, `frames(valuesFn, n, fps=30) -> t[]`.

- [ ] **Step 1: Write failing tests:** `angle` gives 90 for a right angle and 180 for a straight line. `angleFromVertical` gives 0 for a point straight below and 90 for one level with it. `sidePoints` returns left/right points by index. `armPoints` with elbowAngle 90 gives `angle(shoulder, elbow, wrist) ≈ 90 ± 0.5`.
- [ ] **Step 2:** `npm test` → FAIL (modules missing).
- [ ] **Step 3:** Implement `src/geometry.js` and `tests/synth.js`.
- [ ] **Step 4:** `npm test` → all pass.

### Task 2: Rep engine

**Files:** Create `src/engine.js`, `tests/engine.test.js`

**Interfaces – Consumes:** geometry (Task 1), `scoreRep` (Task 3; until then the engine imports it from `src/scoring.js`, so Task 3's `scoreRep` is written first in this task if needed).
**Produces:** `createAnalyzer(config) -> {update(frame) -> Event[], finish() -> Event[], side}`.

Exercise `config` shape:
```
{ id, name, view: 'side'|'front', hint,
  need: string[],                       // point names that must be visible (both sides for front view)
  metric(P) -> number,                  // primary angle in degrees
  startVal, turnVal,                    // metric at the start position and at the turnaround
  concentric: 'out'|'back',             // lifting half is start→turn ('out') or turn→start ('back')
  shortTurn?: Fault, shortEnd?: Fault,  // range faults
  tempo?: { minMs, fault: Fault },      // eccentric (lowering) half shorter than minMs
  checks?: [{ fault, test(P, base, ctx) -> boolean }],  // every frame in a rep; base = P at rep start; ctx = {scale, p, state}
  endChecks?: [{ fault, test(stats) -> boolean }] }      // at finalize; stats = {maxP, minEndP, P_atTurn, base, scale}
```

State machine on progress `p = (m − startVal) / (turnVal − startVal)`:
- **Visibility:** a frame counts only if every `need` point on the chosen side(s) has visibility ≥ 0.5. After 10 bad frames in a row emit `lost` once. On the next good frame emit `found`.
- **Side choice** (side view): the side with the higher `visibilityScore` summed over good frames, locked when the first rep starts.
- **States:**
  - `idle` → `armed` when p ≤ 0.25.
  - `armed` → `rep` when p > 0.30. Emit `start` and record `base`, `scale = torsoLength`, and t0 = last time p ≤ 0.25.
  - In `rep`: track maxP and its time tTurn, and run `checks`. The first time a fault fires, emit `fault`. Each code is recorded once per rep.
  - When p ≤ 0.25: if maxP < 0.5, abort back to `armed` with no rep. Otherwise go to `settle`.
  - In `settle`: track minEndP. Finalize when p > minEndP + 0.08, after 400 ms, or on `finish()`.
- **Finalize:**
  - add `shortTurn` if maxP < 1, and `shortEnd` if minEndP > 0.08;
  - `out`: concentricMs = tTurn − t0 and eccentricMs = tEnd − tTurn (`back` swaps them);
  - add `tempo.fault` if eccentricMs < minMs, then run `endChecks`;
  - score with `scoreRep`, emit `rep`, and return to `armed` (or `rep` if p is already > 0.30).

- [ ] **Step 1: Write failing tests** with a test config whose metric is the elbow angle (startVal 150, turnVal 50, concentric 'out', shortTurn/shortEnd/tempo at 1000 ms):
  - `clean rep counts once`: 150→50→150 over 2 s → exactly one `rep`, no faults, score 100.
  - `half rep flagged`: 150→90→150 → one rep with the shortTurn code.
  - `tiny wobble ignored`: 150→135→150 → zero reps.
  - `jitter does not double count`: a clean rep plus ±5° deterministic noise (sin-based) → exactly 1 rep.
  - `long hold at top`: 150→50, hold 3 s, →150 over 2 s → 1 rep, no tempo fault.
  - `fast lowering flagged`: lowering in 0.5 s → tempo code.
  - `not fully straightened`: 150→50→135 then a pause → shortEnd code.
  - `lost and found`: 12 frames with wrist visibility 0.1 → exactly one `lost`, then one `found`; no rep counted from those frames.
  - `finish flushes settling rep`: a rep that ends on the last frame is emitted by `finish()`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3:** Implement `src/engine.js` as specified.
- [ ] **Step 4:** `npm test` → pass.

### Task 3: Scoring and cues

**Files:** Create `src/scoring.js`, `src/cues.js`, `tests/scoring.test.js`, `tests/cues.test.js`

**Produces:**
- `scoreRep(faults) -> number`, `setScore(reps) -> number`, `badge(score) -> 'good'|'ok'|'bad'`.
- `fatigue(reps) -> number|null`: null if there are fewer than 3 reps. Otherwise the percent slower: last rep's concentricMs against the fastest of the first 3, rounded.
- `createCues() -> {handle(event) -> string|null}`. The rep-number cue is the digit string (`"3"`).

- [ ] **Step 1: Write failing tests:**
  - scoreRep([major, minor]) = 65; scoreRep of five majors = 0;
  - setScore([100, 65]) = 83 (rounded); badge 85 → good, 84 → ok, 64 → bad;
  - fatigue([1000, 900, 1100, 1300]) = 44;
  - cues: a fault mid-rep returns its cue, and that rep's `rep` event then returns null;
  - a rep with no mid-rep fault but a shortTurn returns the shortTurn cue at rep end;
  - a clean rep returns "1";
  - when the same fault happens on reps 1–3, the cue is said on reps 1 and 2 and rep 3 returns "3";
  - a major fault outranks a minor one at rep end;
  - `lost`/`found` return null.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3:** implement. **Step 4:** `npm test` → pass.

### Task 4: The seven exercises

**Files:** Create `src/exercises.js`, `tests/exercises.test.js`

**Produces:** `EXERCISES: Config[]` (in the order: deadlift, bench, lateral-raise, curl, pushdown, overhead-extension, skull-crusher) and `byId(id)`. Each config also has `hint` (set-up text) and `view`.

Values (all angles in degrees; scale = torso length at rep start):

| id | view | metric | start→turn | concentric | shortTurn | shortEnd | tempo | checks |
|---|---|---|---|---|---|---|---|---|
| curl | side | elbow angle | 150→50 | out | not-top "Squeeze to the top" (major) | not-straight "Straighten all the way" (major) | 1000 ms "Slow it down" | elbow-drift: upper arm >35° from down, "Pin your elbows"; swing: torso angle changes >10° from base, "Don't swing" |
| pushdown | side | elbow angle | 90→160 | out | no-lockout "Lock it out" (major) | – | 800 ms "Control it up" | elbow-drift: upper arm angle changes >25° from base, "Elbows still"; rock: torso changes >10°, "Stay still" |
| overhead-extension | side | elbow angle | 160→70 | back | shallow "Go deeper" (major) | no-lockout "Lock it out" (major) | – | elbows-up: upper arm >30° from straight up, "Elbows up" |
| skull-crusher | side | elbow angle | 160→70 | back | shallow "Go deeper" (major) | no-lockout "Lock it out" (major) | – | elbow-drift: upper arm angle changes >25° from base, "Keep elbows still" |
| lateral-raise | front | mean of both arms' angle(hip, shoulder, elbow) | 25→72 | out | low "Up to shoulder height" (major) | – | 1000 ms "Slow it down" | uneven: once p>0.5, left−right >15°, "Keep them even"; shrug: shoulder.y−ear.y <75% of base (only if ears visible ≥0.5), "Shoulders down"; swing: hip-midpoint y moves >0.08×scale, "No swinging" |
| deadlift | side | angle(shoulder, hip, knee) | 95→165 | out | no-lockout "Hips through" (major) | – | – | hips-first: while p<0.4, hip rise >0.12×scale and shoulder rise <40% of hip rise, "Chest up, push the floor" (major); bar-drift: \|wrist.x − midfoot.x\| >0.25×scale, "Keep the bar close"; lean-back: at p≥1 the shoulder is behind the hip by >0.12×scale (facing = sign(foot.x − ankle.x)), "Don't lean back". endCheck: knee angle at turn <160 → no-lockout |
| bench | side | elbow angle | 160→90 | back | shallow "Touch your chest" (major) | no-lockout "Lock it out" (major) | 600 ms "Control the bottom" | hips-up: hip.y rises >0.10×scale above base, "Hips down" |

Fault codes not marked (major) are minor. Every fault has a `focus` phrase (e.g. pin your elbows to your sides).

- [ ] **Step 1: Write failing tests.** For each exercise, build synthetic poses with `tests/synth.js`:
  - (a) a clean rep → 1 rep, 0 faults;
  - (b) its key fault scenario → 1 rep with that code: curl swing, pushdown no-lockout, overhead elbows-up, skull-crusher drift, lateral uneven, deadlift hips-first, bench shallow;
  - (c) **mirrored** (x → 1 − x, sides swapped) versions of (a) and (b) give identical codes and counts.
- [ ] **Step 2:** FAIL. **Step 3:** implement the configs. **Step 4:** pass.

### Task 5: Coach's notes and history

**Files:** Create `src/notes.js`, `src/history.js`, `tests/notes.test.js`, `tests/history.test.js`

**Produces:**
- `coachNotes(set: SetRecord, prev: SetRecord|null, exercise: Config) -> string[]` with sentences, in this order:
  1. Best rep ("Best rep: #3, scored 96.").
  2. Fault summary. Either "Clean set: every rep scored 85 or more." or, for the most common fault, "{Cue-ish label} on {n} of {total} reps. Next set, focus on {focus}."
  3. Speed. With fatigue ≥20: "You slowed down {f}% by the last rep." With fatigue <20: "Your speed held steady." With fewer than 3 reps: no speed sentence.
  4. Comparison with `prev`: "Set score {s}, up/down {d} from your last {name} set." or "…same as your last…".
- `createHistory(storage) -> {add(set) -> SetRecord, list() -> SetRecord[] (newest first), last(exerciseId, excludeId?) -> SetRecord|null, best(exerciseId) -> SetRecord|null}`. Key `formcoach.sets.v1`, capped at 500 sets.

- [ ] **Step 1: Write failing tests:**
  - notes for a clean set, a set with a repeated fault, a fatigued set and a set with a previous set (exact strings);
  - history add/list/last/best with an in-memory storage;
  - **storage that throws** on get/set → list() is [] and add() still returns the record;
  - **corrupt JSON** → treated as empty.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** pass.

### Task 6: Browser app (camera, pose, speech, screens)

**Files:** Create `index.html`, `styles.css`, `src/pose.js`, `src/camera.js`, `src/speech.js`, `src/wakelock.js`, `src/app.js`

**Interfaces – Consumes:** everything above.
**Produces:**
- `pose.js`: `loadPose(onProgress?) -> Promise<{detect(video, tMs) -> Landmark[]|null}>`. Uses `FilesetResolver.forVisionTasks(WASM)` and `PoseLandmarker.createFromOptions` with `{baseOptions:{modelAssetPath: MODEL, delegate:'GPU'}, runningMode:'VIDEO', numPoses:1}`, falling back to delegate 'CPU' if GPU fails.
- `camera.js`: `startCamera(video, facing:'user'|'environment') -> Promise<stop()>`, `playFile(video, file) -> Promise<stop()>`.
- `speech.js`: `createSpeaker() -> {unlock(), say(text), muted (get/set)}`. It cancels any pending speech before each `say`, at rate 1.05.
- `wakelock.js`: `keepAwake() -> Promise<release()>`. Uses `navigator.wakeLock.request('screen')`, falling back to a hidden, muted, looping, inline-playing video when that's unavailable.
- Screens (`<section>` with `hidden`):
  - **home:** grid of 7 exercises plus a History button.
  - **setup:** video, canvas overlay, hint, Ready light, Start, Use a video, and Switch camera.
  - **live:** reps, last-score badge, cue text, Mute and Stop.
  - **summary:** score, rep bars, Coach's notes, rest timer 60/90/120, Again and Done.
  - **history:** list with a PB marker, tap to open a summary.
- Loop: `requestAnimationFrame` → `detect` → draw the skeleton (`DrawingUtils` + `PoseLandmarker.POSE_CONNECTIONS`) → during a set `analyzer.update` → `cues.handle` → `speaker.say` and the UI updates. Ready is shown when every `need` point has had visibility ≥0.5 for 1 s. The live set ends on Stop, after 8 s without a rep event (30 s before the first rep), or when the video file ends.

- [ ] **Step 1:** Serve the folder (`npx --yes http-server -p 5173 -c-1 .` or `python -m http.server 5173`) and open it in the browser pane. The home screen lists 7 exercises.
- [ ] **Step 2:** Open Setup. The model loads with a visible progress or status line, and nothing shows in the console's error output.
- [ ] **Step 3:** Use a video: play a test clip. The skeleton draws, and a set runs and ends at the clip's end with a summary.
- [ ] **Step 4:** The layout works at 375 px wide (phone) with no sideways scroll.

### Task 7: Installable app (PWA)

**Files:** Create `manifest.webmanifest`, `sw.js`, `scripts/make-icons.mjs`, `icons/*.png`; modify `index.html` (link manifest, apple-touch-icon, meta theme-color, apple-mobile-web-app-capable, SW registration).

- `sw.js`:
  - precache the app shell (the html, css, all `src/*.js`, the manifest and icons) under cache `formcoach-v1`;
  - fetch: shell requests are cache-first; requests to `cdn.jsdelivr.net` and `storage.googleapis.com` go to a runtime cache, cache-first then network;
  - activate: delete old caches.
- Icons: `make-icons.mjs` writes 192, 512 and 180 (apple-touch) PNGs, a dumbbell shape on a solid background, using only `node:zlib`.

- [ ] **Step 1:** `node scripts/make-icons.mjs` → three PNG files exist with the right sizes.
- [ ] **Step 2:** In the browser pane: the service worker registers, the manifest parses (check via JS: `navigator.serviceWorker.controller` after reload, and `fetch('manifest.webmanifest').then(r=>r.json())`).
- [ ] **Step 3:** `npm test` still passes.

### Task 8: Publish to GitHub Pages and install on the phones

- [ ] **Step 1:** `git init`, add the files and commit (with the owner's go-ahead).
- [ ] **Step 2:** The owner creates a free GitHub account and an empty public repo `form-coach`. Push over HTTPS; the owner signs in through Git Credential Manager's browser window.
- [ ] **Step 3:** The owner enables Pages (Settings → Pages → Deploy from branch → main / root). The site opens at `https://<user>.github.io/form-coach/`.
- [ ] **Step 4:** Install:
  - iPhone: Safari → Share → Add to Home Screen.
  - Android: Chrome → ⋮ → Add to Home screen / Install app.
  - On first use, allow the camera.
