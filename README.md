# Form Coach

A free web app for your phone. It watches you lift through the camera, counts your reps, scores each one and calls out form cues while you train.

Exercises: deadlift, bench press, lateral raise, bicep curl, triceps pushdown, overhead triceps extension, skull crusher.

## Install on your phone

Open the app's web address once, then:

- **iPhone (Safari):** tap Share, then **Add to Home Screen**.
- **Android (Chrome):** tap the ⋮ menu, then **Install app** (or **Add to Home screen**).

The first open needs internet to fetch the body-tracking model (about 20 MB). After that it works offline.

## Using it

1. Pick an exercise and follow the set-up hint (side view for most lifts, face the phone for lateral raises).
2. Prop the phone up so the green light says you're in frame, tap **Start set**, and get into position. It counts down, then coaches you rep by rep.
3. The set ends when you tap **Stop**, or after 8 seconds without a rep.
4. The summary shows each rep's score, Coach's notes and a rest timer. History keeps your sets and marks your best.

You can also check a recorded clip with **Use a video**.

## Privacy

Everything runs on your phone. Video is never uploaded or saved; only set scores are kept, on the phone itself.

## For developers

Plain HTML, CSS and JavaScript modules, with no build step. Body tracking is [MediaPipe Pose Landmarker](https://developers.google.com/mediapipe) (Apache 2.0), loaded from public CDNs.

- `npm test` runs the rep-counting, scoring and notes tests (Node 20+).
- `node scripts/make-icons.mjs` regenerates the icons.
- `dev/replay.js` replays a video frame by frame through the engine, for checking real footage in a browser console.
