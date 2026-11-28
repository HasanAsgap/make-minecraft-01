// Every sound in the isles, made with WebAudio at the moment it is heard: a mine thud, a build tap, a
// long low rumble for the rim giving way, a rising chime for a crystal, and the two end stingers. No
// audio files are loaded; the noise comes from a buffer filled here.

export function createAudio() {
  let ctx = null;
  let master = null;
  let noise = null;
  let mute = false;

  function ready() {
    if (mute) return null;
    if (!ctx) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      const length = Math.floor(ctx.sampleRate * 1.6);
      noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + white * 0.02) * 0.995;
        data[i] = white * 0.7 + last * 3;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBurst({ dur = 0.2, from = 900, to = 500, type = 'bandpass', q = 1.1, gain = 0.25, delay = 0 }) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noise;
    src.playbackRate.value = 1;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    const amp = c.createGain();
    amp.gain.setValueAtTime(0.0008, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(filter).connect(amp).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  function tone({ from = 440, to = 440, dur = 0.18, type = 'sine', gain = 0.16, delay = 0, vibrato = 0 }) {
    const c = ready();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    if (vibrato > 0) {
      const lfo = c.createOscillator();
      const depth = c.createGain();
      lfo.frequency.value = 17;
      depth.gain.value = vibrato;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t0);
      lfo.stop(t0 + dur + 0.05);
    }
    const amp = c.createGain();
    amp.gain.setValueAtTime(0.0008, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(amp).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() {
      ready();
    },
    toggleMute() {
      mute = !mute;
      if (master) master.gain.value = mute ? 0 : 0.5;
      return mute;
    },
    mine(kind) {
      const stone = kind === 'Stone' || kind === 'Copper';
      noiseBurst({ dur: 0.13, from: stone ? 2400 : 1200, to: stone ? 500 : 320, q: stone ? 1.8 : 0.8, gain: 0.3 });
      tone({ from: stone ? 150 : 105, to: stone ? 80 : 62, dur: 0.1, type: 'triangle', gain: 0.16 });
    },
    place() {
      noiseBurst({ dur: 0.07, from: 1700, to: 700, q: 0.7, gain: 0.18 });
      tone({ from: 260, to: 170, dur: 0.08, type: 'square', gain: 0.06 });
    },
    step() {
      noiseBurst({ dur: 0.06, from: 700, to: 320, q: 0.5, gain: 0.06 });
    },
    crumble() {
      noiseBurst({ dur: 1.5, from: 320, to: 60, type: 'lowpass', q: 2.5, gain: 0.42 });
      noiseBurst({ dur: 0.9, from: 1200, to: 200, q: 0.8, gain: 0.1, delay: 0.18 });
      tone({ from: 74, to: 43, dur: 1.2, type: 'sine', gain: 0.12 });
    },
    crystal() {
      tone({ from: 880, dur: 0.5, type: 'sine', gain: 0.16 });
      tone({ from: 1318, dur: 0.55, type: 'sine', gain: 0.12, delay: 0.07 });
      tone({ from: 1760, dur: 0.7, type: 'sine', gain: 0.1, delay: 0.14 });
      tone({ from: 2637, dur: 0.5, type: 'triangle', gain: 0.04, delay: 0.2 });
    },
    won() {
      [523, 659, 784, 1046].forEach((freq, i) => tone({ from: freq, dur: 0.6, type: 'triangle', gain: 0.13, delay: i * 0.13 }));
    },
    lost() {
      tone({ from: 320, to: 48, dur: 1.4, type: 'sawtooth', gain: 0.1 });
      noiseBurst({ dur: 1.1, from: 500, to: 40, type: 'lowpass', q: 1.5, gain: 0.3 });
    },
  };
}
