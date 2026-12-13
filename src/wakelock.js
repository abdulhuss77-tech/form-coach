// Keeps the screen on during a set (browser only). Returns a release function and whether
// it worked, so the app can show a tip when the phone doesn't support it.

export async function keepAwake() {
  if (!('wakeLock' in navigator)) return { ok: false, release: async () => {} };
  let lock = null;
  const request = async () => {
    try {
      lock = await navigator.wakeLock.request('screen');
    } catch {
      lock = null;
    }
  };
  await request();
  // The lock drops when the app goes to the background; take it again on return.
  const again = () => {
    if (document.visibilityState === 'visible' && (!lock || lock.released)) request();
  };
  document.addEventListener('visibilitychange', again);
  return {
    ok: Boolean(lock),
    release: async () => {
      document.removeEventListener('visibilitychange', again);
      try {
        await lock?.release();
      } catch {
        // already released
      }
    },
  };
}
