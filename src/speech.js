// Spoken cues through the phone's built-in voice (browser only). iPhone Safari only speaks
// after a tap, so unlock() is called from the Start button.

export function createSpeaker() {
  const synth = globalThis.speechSynthesis;
  let muted = false;
  let voice = null;

  const pick = () => {
    const voices = synth?.getVoices?.() || [];
    voice = voices.find((v) => /^en[-_]/i.test(v.lang) && v.localService)
      || voices.find((v) => /^en/i.test(v.lang))
      || null;
  };
  pick();
  synth?.addEventListener?.('voiceschanged', pick);

  function speakNow(text) {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || 'en-US';
    u.rate = 1.05;
    synth.speak(u);
  }

  return {
    unlock() {
      if (!synth) return;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      synth.speak(u);
    },
    say(text) {
      if (!synth || muted || !text) return;
      if (synth.speaking || synth.pending) {
        // newest cue wins; Safari drops an utterance spoken right after cancel(), so wait a beat
        synth.cancel();
        setTimeout(() => speakNow(text), 60);
      } else {
        speakNow(text);
      }
    },
    get muted() {
      return muted;
    },
    set muted(v) {
      muted = Boolean(v);
      if (muted) synth?.cancel();
    },
  };
}
