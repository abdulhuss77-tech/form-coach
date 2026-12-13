// MediaPipe Pose Landmarker wrapper (browser only). The library and model load from their
// public CDNs the first time; the service worker caches them for offline use afterwards.

const VERSION = '1.2.3';
const BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

// Body-only skeleton lines (MediaPipe indices), skipping the face.
export const BONES = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32],
];

let ready = null;

export function loadPose() {
  ready ??= (async () => {
    const vision = await import(`${BASE}/vision_bundle.mjs`);
    const { FilesetResolver, PoseLandmarker } = vision;
    const files = await FilesetResolver.forVisionTasks(`${BASE}/wasm`);
    const make = (delegate) => PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: 'VIDEO',
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    let landmarker;
    try {
      landmarker = await make('GPU');
    } catch {
      landmarker = await make('CPU');
    }
    let last = 0;
    return {
      detect(video, ts) {
        const t = Math.max(Math.round(ts), last + 1); // timestamps must keep increasing
        last = t;
        const result = landmarker.detectForVideo(video, t);
        return result?.landmarks?.[0] || null;
      },
    };
  })();
  ready.catch(() => { ready = null; }); // allow a retry after a failed load
  return ready;
}
