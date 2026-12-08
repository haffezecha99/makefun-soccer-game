// Procedural match audio with the Web Audio API: whistles, kicks, crossbar clangs,
// crowd roar and the murmur of a night crowd. No sound files, no network.

export class AudioFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.crowdGain = null;
    this.whistleReady = false;
  }

  /** Lazily create the audio graph (a browser needs a user gesture first). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);

    // A permanent crowd bed: filtered noise, its level follows the excitement.
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = (last + (Math.random() * 2 - 1) * 0.35) * 0.92;
      data[i] = last;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const tone = this.ctx.createBiquadFilter();
    tone.type = 'bandpass';
    tone.frequency.value = 520;
    tone.Q.value = 0.6;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.05;
    noise.connect(tone).connect(this.crowdGain).connect(this.master);
    noise.start();
    this.crowdNoise = noise;
    this.whistleReady = true;
  }

  /** Keep the crowd bed humming at the given excitement 0..1. */
  setCrowdLevel(excitement) {
    if (!this.ctx) return;
    const target = 0.04 + excitement * 0.3;
    this.crowdGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);
  }

  /** Short sharp referee whistle; long=true gives the full-time blast. */
  whistle(long = false) {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const dur = long ? 0.9 : 0.32;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2350, t);
    osc.frequency.setValueAtTime(2500, t + dur * 0.5);
    const trill = this.ctx.createOscillator();
    trill.type = 'sine';
    trill.frequency.value = 38;
    const trillGain = this.ctx.createGain();
    trillGain.gain.value = 240;
    trill.connect(trillGain).connect(osc.frequency);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    env.gain.setValueAtTime(0.12, t + dur - 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(env).connect(this.master);
    osc.start(t); trill.start(t);
    osc.stop(t + dur); trill.stop(t + dur);
  }

  /** Boot of the boot on the ball: thump plus a click, louder with power. */
  kick(power = 0.6) {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190 + 160 * power, t);
    osc.frequency.exponentialRampToValueAtTime(52, t + 0.12);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.28 * (0.4 + power * 0.6), t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(env).connect(this.master);
    osc.start(t); osc.stop(t + 0.18);
    this.noiseBurst(0.05, 2600, 0.05 + power * 0.08);
  }

  /** Metallic crossbar/post clang. */
  postClang() {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const f of [820, 1230, 1870]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f;
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.12, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(env).connect(this.master);
      osc.start(t); osc.stop(t + 0.5);
    }
  }

  /** Sliding tackle: a soft grassy swipe. */
  tackle() {
    this.noiseBurst(0.22, 900, 0.12);
  }

  /** Goal roar: a swelling cheer from the crowd bed plus a bright wash. */
  goalRoar() {
    this.ensure();
    if (!this.ctx) return;
    this.noiseBurst(1.6, 700, 0.34, 'lowpass');
    this.noiseBurst(1.1, 1800, 0.16);
    this.setCrowdLevel(1);
  }

  /** Rising "ooooh" for a near miss or a big chance. */
  crowdOoh() {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.linearRampToValueAtTime(520, t + 0.7);
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.06, t + 0.25);
    env.gain.linearRampToValueAtTime(0.0001, t + 0.9);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1200;
    osc.connect(filter).connect(env).connect(this.master);
    osc.start(t); osc.stop(t + 1);
  }

  /** Generic filtered-noise burst used by kicks, slides and roars. */
  noiseBurst(dur, freq, gain, type = 'bandpass') {
    this.ensure();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(env).connect(this.master);
    src.start(t);
  }
}