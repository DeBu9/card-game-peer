// audio.js — every sound is synthesized with WebAudio: paper swishes, ink
// drops, shield chimes and little arpeggios. No audio files, nothing loaded.
// Browsers require a user gesture first, so the context is created lazily on
// the first interaction; M toggles mute.

let ctx = null;
let muted = false;

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  return ctx;
}

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

// One enveloped oscillator note. type: sine/triangle/square/sawtooth.
function tone(freq, { at = 0, dur = 0.18, type = 'sine', gain = 0.12, slide = 0 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + at;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// Filtered noise burst: the paper-and-ash layer under most actions.
function noise({ at = 0, dur = 0.15, gain = 0.08, freq = 1800 } = {}) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + at;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 0.8;
  const amp = ac.createGain();
  amp.gain.value = gain;
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

const SUIT_NOTES = { ember: 392, tide: 330, thorn: 262, star: 523 };

export const sfx = {
  unlock() { ensure(); },
  play(suit) {
    noise({ dur: 0.12, gain: 0.1, freq: 2400 }); // card leaves the hand
    tone(SUIT_NOTES[suit] || 330, { type: 'triangle', dur: 0.22, gain: 0.1 });
    tone((SUIT_NOTES[suit] || 330) * 1.5, { at: 0.05, type: 'sine', dur: 0.2, gain: 0.06 });
  },
  damage(big) {
    noise({ dur: 0.2, gain: big ? 0.2 : 0.12, freq: 500 });
    tone(big ? 98 : 131, { type: 'sawtooth', dur: 0.28, gain: 0.1, slide: -50 });
  },
  shield() {
    tone(880, { type: 'sine', dur: 0.3, gain: 0.07 });
    tone(1320, { at: 0.04, type: 'sine', dur: 0.35, gain: 0.05 });
  },
  heal() {
    [523, 659, 784].forEach((f, i) => tone(f, { at: i * 0.07, type: 'sine', dur: 0.3, gain: 0.07 }));
  },
  draw() { noise({ dur: 0.09, gain: 0.06, freq: 3200 }); },
  ink() { tone(1047, { type: 'sine', dur: 0.15, gain: 0.06, slide: 300 }); },
  resonance() {
    tone(784, { type: 'triangle', dur: 0.25, gain: 0.09 });
    tone(1175, { at: 0.06, type: 'triangle', dur: 0.3, gain: 0.08 });
  },
  fullPage() {
    [392, 523, 659, 784].forEach((f, i) => tone(f, { at: i * 0.06, type: 'triangle', dur: 0.3, gain: 0.09 }));
  },
  turn() { tone(440, { type: 'sine', dur: 0.18, gain: 0.06 }); },
  denied() { tone(196, { type: 'square', dur: 0.14, gain: 0.05 }); },
  win() {
    [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, { at: i * 0.11, type: 'triangle', dur: 0.5, gain: 0.11 }));
    noise({ at: 0.45, dur: 0.5, gain: 0.04, freq: 4000 });
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, { at: i * 0.16, type: 'sine', dur: 0.55, gain: 0.1 }));
  },
};
