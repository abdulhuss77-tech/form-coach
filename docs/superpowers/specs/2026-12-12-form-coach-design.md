# Form Coach: design

Date: 2026-12-12
Status: draft, waiting for owner approval

## 1. What it is and why

A personal gym form coach that runs on the owner's iPhone and Android phone. You prop the phone up, do a set, and the app watches you live through the camera. It counts reps, scores each one and calls out form cues out loud while you lift ("lock out", "pin your elbows"). After the set it shows a breakdown of every rep.

It was inspired by a post where Claude tracked 33 body points across a recorded gym video, scored each rep and wrote a form report. The owner wants the same idea for themselves, but live during the set, for the lifts they actually train.

It's for the owner's personal use only: one user, two phones.

## 2. Goals, non-goals, anti-goals

**Goals**
- Live feedback during the set: a rep count, a score for each rep, and a spoken cue when form breaks down.
- Six exercises: deadlift, bench press, lateral raise, bicep curl, triceps pushdown, overhead triceps extension.
- Works on both iPhone (Safari) and Android (Chrome) from one link, and can be added to the home screen like an app.
- Video never leaves the phone. All tracking runs on the device.
- A summary after each set, plus a history of past sets so progress is visible.

**Non-goals (not in version 1)**
- App Store or Play Store listing.
- Accounts, logins or cloud sync between the two phones. Each phone keeps its own history.
- Other exercises (squats, rows and so on). The design should make adding one easy, but none are built now.
- Judging spinal rounding. Body tracking sees joints, not the spine.
- Reading the weight on the bar or multiple people in frame.
- A Claude-written report. This is pending the owner's answer (see section 12).

**Anti-goals (failure even if it technically works)**
- **Nagging.** A cue on every rep, or the same cue over and over, gets the app switched off. Say less, and say what matters most.
- **Crying wolf.** Flagging a good rep as bad destroys trust. When unsure, stay quiet: a missed fault is better than a false one.
- **Feeling laggy.** If the skeleton overlay or the cues trail behind the movement, it feels broken.
- **Uploading gym video anywhere.**

## 3. Constraints

- The owner works on a Windows PC with no Mac, so no native iPhone app. That rules out Apple's $99-a-year account and Xcode.
- The camera only works on a secure (HTTPS) web address, so the app has to be hosted. The plan is free GitHub Pages. The owner creates the free GitHub account themselves.
- The app must run well on phones from roughly the last 4 to 5 years.
- Safari on iPhone only plays speech after a tap. Starting the set from a button tap unlocks it.
- The phone screen must stay awake during a set.

## 4. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| **Web app (PWA) on free hosting** | One version for both phones, no Mac or Apple fee, testable on the PC. Slightly less smooth than native on older phones, and needs a free hosting account. | **Picked by the owner** |
| Native app (React Native or Flutter) | Smoothest tracking and best camera control. Installing on iPhone needs the $99-a-year Apple account. Much more work, and it can't be tested on a phone from the PC. | Rejected |
| Claude artifact page | Easiest to share, but its sandbox blocks live camera access. It only fits a record-then-analyse design. | Ruled out by the live requirement |

## 5. How it works (what the owner does)

1. **Open the app** from the home-screen icon and pick an exercise.
2. **Set up.** The screen says where to put the phone (for example "Side view, phone at hip height, 2 to 3 m away") and shows the camera with a skeleton drawn over the body. A "Ready" light turns green once every joint it needs is visible.
3. **Tap Start.** It counts down out loud ("3, 2, 1, go") and starts watching.
4. **Lift.**
   - After each rep it says the rep number.
   - If the rep had a fault, it says one short cue instead.
   - The screen shows the rep count, a coloured score badge for the last rep and the cue text.
5. **The set ends** when you tap Stop, or after 8 seconds with no rep.
6. **Summary.** You get a set score, each rep's score and faults, a speed bar for each rep and how much you slowed down by the end. The set is saved to history automatically.

Live screen sketch:

```
┌───────────────────────────────┐
│ Bicep curl            🔇  ■ Stop │
│                               │
│        (camera view +         │
│         skeleton lines)       │
│                               │
│   REPS  7          LAST  85   │
│   "Pin your elbows"           │
└───────────────────────────────┘
```

Summary sketch:

```
Bicep curl — 8 reps — set score 82
Rep 1  ███████████ 95
Rep 2  ██████████  92
...
Rep 7  ███████     70  elbows drifted
Rep 8  ██████      64  didn't straighten fully
Speed: last rep 38% slower than first
[ Again ]  [ Done ]
```

Screens: **Home** (exercise grid and a History button), **Setup**, **Live set**, **Summary**, **History** (past sets by date, tap to open a summary, plus a small trend of average score for each exercise).

Extra: a **"Use a video"** button plays a saved video from the phone's gallery through the same analysis. It exists for testing during the build, and it lets the owner check an old clip.

## 6. Exercises and checks

Body tracking gives 33 points per frame. Every check uses angles between joints or distances measured relative to the body's own size (torso length), so it doesn't matter how far away the phone is. **All numbers below are starting values to tune during testing, not fixed rules.**

The app watches whichever side of the body faces the camera. It picks the side whose points the tracker sees more clearly.

| Exercise | Camera | Rep is counted on | Checks (cue) |
|---|---|---|---|
| **Bicep curl** | Side | Elbow angle: straight (≥150°) → curled (≤50°) → straight | Elbow drifts forward ("Pin your elbows"), torso swings more than ~10° ("Don't swing"), bottom not straight ("Straighten all the way"), top not reached ("Squeeze to the top"), lowering under ~1 s ("Slow it down") |
| **Triceps pushdown** | Side | Elbow angle: bent (≤90°) → locked out (≥160°) → bent | Elbows drift ("Elbows still"), no lockout ("Lock it out"), torso rocks ("Stay still"), fast return ("Control it up") |
| **Overhead triceps extension** | Side | Elbow angle: stretched (≤70°) → locked out (≥160°) | Upper arm leans more than ~30° from vertical ("Elbows up"), no lockout ("Lock it out"), shallow stretch ("Go deeper") |
| **Lateral raise** | Front | Arm angle from the torso: down (≤25°) → up (80–100°) → down | Below ~70° ("Up to shoulder height"), arms more than ~15° uneven ("Keep them even"), shoulders rise toward ears ("Shoulders down"), body swings ("No swinging"), fast lowering ("Slow it down") |
| **Deadlift** | Side | Hip angle: bent (<100°) → locked out (hip and knee ≥165°) | No lockout ("Hips through"), hips rise before the shoulders ("Chest up, push the floor"), wrists drift forward of mid-foot ("Keep the bar close"), leaning back at the top ("Don't lean back") |
| **Bench press** | Side (lying) | Elbow angle: down (≤90°) → locked out (≥160°) | No lockout ("Lock it out"), shallow rep ("Touch your chest"), hips lift ("Hips down"), bounce at the bottom ("Control the bottom") |

Rep counting uses a simple state machine for each exercise (down → up → down) with a margin, so small wobbles near a threshold don't count as extra reps. Frames where the needed joints are poorly seen are skipped, not guessed.

## 7. Scoring

- Each rep starts at 100.
- **Major faults take off 25:** partial range, no lockout, hips rising first.
- **Minor faults take off 10:** tempo, swing, drift, unevenness, shrug.
- Scores never go below 0.
- Set score is the average of the rep scores.
- Badge colours: 85+ green, 65–84 amber, under 65 red.
- Speed for each rep is the time of the lifting half (curl up, press up, pull up). Fatigue is how much slower the last rep was than the fastest early rep.

## 8. Spoken cue rules

- At most one cue per rep. If several faults happen, say the highest-priority one (major before minor).
- Say a cue as soon as the fault is detected, even mid-rep, so it's useful in time. Otherwise say the rep number when the rep ends.
- Don't repeat the same cue on more than 2 reps in a row. After that, just count, so it doesn't nag.
- If the tracker loses the body, show "Step back into view" on screen and don't count.
- A mute button on the live screen. Voice uses the phone's built-in speech, in English.

## 9. Saving and history

- Sets are saved on the phone itself (browser storage): exercise, date, rep scores, faults and speeds. No video is saved.
- Each phone has its own history. There is no syncing (see non-goals).

## 10. Technical decisions (builder's calls, made by Claude)

- **Plain HTML, CSS and JavaScript modules, no framework or build step.** It's small enough not to need one, and easier to host and fix.
- **Body tracking:** Google MediaPipe Tasks Vision "Pose Landmarker" (33 points), running on the phone's graphics chip. Start with the "lite" model for speed and switch to "full" if accuracy is poor. The library and model load from their public CDN the first time, and the app caches them so it works offline after that.
- **Camera:** front camera by default so you can see the counter, with a button to switch to the back camera.
- **Home-screen app:** a web app manifest, icons and a service worker (installable, works offline).
- **Screen stays on:** the Screen Wake Lock API, with a fallback for older iPhones.
- **Voice:** the browser's built-in speech (Web Speech API), unlocked by the Start tap.
- **Code layout:** the exercise rules and rep counting are plain functions that take body points and return reps and faults. They have no camera or screen code, so they can be unit-tested on the PC with recorded point sequences (Node's built-in test runner).
- **Hosting:** GitHub Pages. The owner creates and signs in to the account themselves.

## 11. Testing

- **Unit tests:** feed made-up and recorded point sequences into each exercise's rules (a clean rep, a half rep, a swinging rep and so on) and check the rep count, scores and faults.
- **On the PC:** the "Use a video" mode with real clips of each exercise. The owner's own phone videos are the best test material.
- **On the phones:** the owner tries each exercise live and reports which cues fire wrongly, and thresholds get tuned from that.

## 12. Owner's answers (2026-12-12)

- **No money:** no paid services. No Claude-written report, so there's no API key and no cost. Hosting stays on free GitHub Pages.
- **"Do everything you see fit":** the owner handed the remaining calls to Claude. Claude decided:
  - **Triceps:** cable pushdowns, overhead extensions **and skull crushers**. Skull crushers are filmed from the side, lying on a bench. Reps are counted on the elbow angle, stretched (≤70°) to locked out (≥160°). Checks: the upper arm drifts more than ~25° ("Keep elbows still"), no lockout ("Lock it out"), shallow stretch ("Go deeper"). That makes **seven exercises** in total. Dips are left out because they need a different set-up and safety rules.
  - **Free "Coach's notes" in place of the Claude report:** a short written paragraph on the summary screen, built from the set's data with fixed sentence templates. It covers your best rep, the fault that came up most with one thing to focus on next set, how much you slowed down, and a comparison with your last set of the same exercise. No AI service, no cost.
  - **Rest timer:** after a set, an optional rest countdown (60, 90 or 120 seconds) that says "Rest over" out loud at the end.
  - **Personal best:** the History screen marks your best set score for each exercise.

## 13. Left to the builder

- Exact thresholds, cue wording and priority order within each exercise, tuned in testing.
- Visual design of the screens, within the sketches above.
- The offline-caching details and the wake-lock fallback method.
- Icons and the app name shown on the home screen (working name: "Form Coach").

**Small calls Claude made while checking the design (the owner can overrule them):**
- Each exercise defines where a rep starts. Deadlifts, curls and raises start at the bottom. Bench starts at the top, after unracking.
- Before the first rep, the set waits up to 30 seconds (not 8) so there's time to get into position.
- Alternating curls seen from the side only show the near arm. Version 1 counts the near arm's reps, so curl both arms together, or film each side separately.
- The front-camera preview is mirrored, like a mirror at the gym. The analysis isn't affected.
- The set-up hint for bench tells you to put the phone at bench height, side-on.
