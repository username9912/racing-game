// Procedural WebAudio: an engine hum that follows speed, start-light beeps, an overtake
// chime, contact thuds and a finish fanfare. No audio files, nothing over the network.
// The context starts on the first user gesture; M toggles mute.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function tone(freq, seconds, type = 'sine', gain = 0.12, when = 0) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  return {
    /** Call on any user gesture so the browser allows sound. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Engine pitch and volume follow the player's speed each frame. */
    engine(speedFrac, racing) {
      if (!ctx || !engineOsc) return;
      const target = muted || !racing ? 0 : 0.02 + speedFrac * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(55 + speedFrac * 165, ctx.currentTime, 0.08);
    },
    lightBeep(green) {
      tone(green ? 880 : 440, green ? 0.4 : 0.18, 'square', 0.08);
    },
    overtake() {
      tone(660, 0.12, 'triangle', 0.14);
      tone(990, 0.2, 'triangle', 0.14, 0.1);
    },
    lap() {
      tone(523, 0.15, 'triangle', 0.12);
      tone(784, 0.22, 'triangle', 0.12, 0.12);
    },
    contact() {
      tone(120, 0.12, 'square', 0.1);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, i * 0.14));
    },
  };
}
