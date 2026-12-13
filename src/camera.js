// Video sources (browser only): the live camera, or a video file from the phone.

export async function startCamera(video, facing = 'user') {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
    audio: false,
  });
  video.removeAttribute('src');
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  await video.play();
  return () => {
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
}

// Loads a video file without playing it: the app steps through it frame by frame, so every
// lift is checked however fast or slow the phone is.
export async function openFile(video, file) {
  const url = URL.createObjectURL(file);
  video.srcObject = null;
  video.muted = true;
  video.playsInline = true;
  video.loop = false;
  video.preload = 'auto';
  video.src = url;
  await new Promise((resolve, reject) => {
    video.addEventListener('loadedmetadata', resolve, { once: true });
    video.addEventListener('error', () => reject(video.error), { once: true });
  });
  try {
    await video.play(); // iPhone only fetches frames after a play()
  } catch {
    // muted inline video may still refuse; seeking below loads frames anyway
  }
  video.pause();
  if (!Number.isFinite(video.duration)) {
    // some recordings report no length until the end has been reached once
    video.currentTime = 1e7;
    await new Promise((r) => video.addEventListener('seeked', r, { once: true }));
  }
  if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('unknown video length');
  return () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  };
}
