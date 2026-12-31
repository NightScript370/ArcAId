// All sound is synthesised with Web Audio: effects plus a tiny step sequencer.
import { TRACKS, SCALES } from './tracks.js';
import { load, save } from './storage.js';

const midi = (n) => 440 * 2 ** ((n - 69) / 12);

export class Sound {
  constructor() {
    this.ctx = null; // created on the first key/click, as browsers require
    this.muted = load('muted', false);
    this.track = null;
    this.tempo = 1;
    this.play = this.play.bind(this);
  }

  /** Call from any user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = this.ctx = new Ctx();
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    const squash = ctx.createDynamicsCompressor();
    this.master.connect(squash).connect(ctx.destination);
    this.fxBus = ctx.createGain(); this.fxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.36; this.musicBus.connect(this.master);
    // Short feedback echo: the signature SNES reverb trick.
    const echo = ctx.createDelay(1); echo.delayTime.value = 0.19;
    const feedback = ctx.createGain(); feedback.gain.value = 0.32;
    this.echo = ctx.createGain(); this.echo.gain.value = 0.35;
    this.echo.connect(echo).connect(feedback).connect(echo);
    echo.connect(this.musicBus);

    const len = ctx.sampleRate;
    this.noiseBuf = ctx.createBuffer(1, len, len);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    this.stepNo = 0;
    this.nextTime = ctx.currentTime + 0.1;
    setInterval(() => this.schedule(), 60);
  }

  toggleMute() {
    this.muted = !this.muted;
    save('muted', this.muted);
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.02);
    return this.muted;
  }

  suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }

  music(name) {
    if (this.track === name) return;
    this.track = name;
    this.tempo = 1;
    this.stepNo = 0;
    if (this.ctx) this.nextTime = this.ctx.currentTime + 0.12;
  }

  tone(f0, f1, dur, { type = 'square', vol = 0.2, at = 0, bus = this.fxBus, cutoff = 5000 } = {}) {
    const { ctx } = this;
    const t = Math.max(ctx.currentTime, at || ctx.currentTime);
    const osc = ctx.createOscillator(), gain = ctx.createGain(), lp = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    lp.type = 'lowpass'; lp.frequency.value = cutoff;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    osc.connect(lp).connect(gain).connect(bus);
    osc.start(t); osc.stop(t + dur + 0.02);
    return gain;
  }

  noise(dur, cutoff, { vol = 0.25, at = 0, type = 'lowpass', bus = this.fxBus } = {}) {
    const { ctx } = this;
    const t = Math.max(ctx.currentTime, at || ctx.currentTime);
    const src = ctx.createBufferSource(), gain = ctx.createGain(), f = ctx.createBiquadFilter();
    src.buffer = this.noiseBuf;
    f.type = type; f.frequency.setValueAtTime(cutoff, t);
    if (type === 'lowpass') f.frequency.exponentialRampToValueAtTime(Math.max(60, cutoff * 0.15), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    src.connect(f).connect(gain).connect(bus);
    src.start(t, Math.random() * 0.4, dur + 0.02);
  }

  /** Play a named effect. */
  play(name) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const run = (notes, gap, dur, opt) =>
      notes.forEach((n, i) => this.tone(midi(n), midi(n), dur, { ...opt, at: now + i * gap }));
    switch (name) {
      case 'move': this.tone(520, 620, 0.05, { vol: 0.09 }); break;
      case 'select': run([72, 79, 84], 0.05, 0.12, { vol: 0.14 }); break;
      case 'back': run([72, 65], 0.06, 0.1, { vol: 0.12 }); break;
      case 'coin': run([83, 88], 0.08, 0.35, { vol: 0.16 }); break;
      case 'deny': this.tone(140, 110, 0.12, { type: 'sawtooth', vol: 0.13 }); break;
      case 'tick': this.tone(880, 880, 0.06, { vol: 0.12 }); break;
      case 'eat': run([76, 83], 0.04, 0.09, { vol: 0.15 }); break;
      case 'place': this.tone(300, 520, 0.09, { type: 'triangle', vol: 0.3 }); break;
      case 'paddle': this.tone(260, 330, 0.07, { vol: 0.14 }); break;
      case 'brick': this.tone(620, 900, 0.07, { vol: 0.12 }); this.noise(0.06, 5000, { vol: 0.07 }); break;
      case 'power': run([67, 71, 74, 79, 83], 0.045, 0.14, { vol: 0.13 }); break;
      case 'flap': this.tone(330, 620, 0.09, { type: 'triangle', vol: 0.28 }); break;
      case 'shoot': this.tone(980, 240, 0.11, { type: 'sawtooth', vol: 0.09 }); break;
      case 'launch': this.tone(180, 520, 0.2, { type: 'sawtooth', vol: 0.09 }); this.noise(0.18, 1800, { vol: 0.09 }); break;
      case 'thrust': this.noise(0.09, 500, { vol: 0.12 }); break;
      case 'boom': this.noise(0.32, 1600, { vol: 0.28 }); this.tone(150, 45, 0.25, { type: 'triangle', vol: 0.3 }); break;
      case 'bigboom': this.noise(0.8, 2400, { vol: 0.4 }); this.tone(120, 28, 0.7, { type: 'triangle', vol: 0.45 }); break;
      case 'splat': this.noise(0.22, 900, { vol: 0.4 }); this.tone(420, 60, 0.22, { type: 'sine', vol: 0.35 }); break;
      case 'type': this.tone(1200, 1100, 0.025, { vol: 0.05 }); break;
      case 'message': run([79, 84], 0.06, 0.1, { type: 'triangle', vol: 0.22 }); break;
      case 'win': run([72, 76, 79, 84, 79, 84], 0.08, 0.18, { vol: 0.15 }); break;
      case 'lose': run([67, 64, 60, 55], 0.1, 0.2, { vol: 0.14 }); break;
      case 'over': run([72, 67, 64, 60, 58, 55, 48], 0.13, 0.3, { vol: 0.15 }); break;
      case 'warp': this.tone(90, 1800, 0.9, { type: 'sawtooth', vol: 0.12 }); this.noise(0.9, 4000, { vol: 0.12 }); break;
    }
  }

  /** Look a little ahead and queue sixteenth notes on the audio clock. */
  schedule() {
    const t = TRACKS[this.track];
    if (!t || this.ctx.state !== 'running') return;
    if (this.nextTime < this.ctx.currentTime) this.nextTime = this.ctx.currentTime + 0.05;
    const len = 60 / (t.bpm * this.tempo) / 4;
    while (this.nextTime < this.ctx.currentTime + 0.2) {
      this.playStep(t, this.stepNo++, this.nextTime, len);
      this.nextTime += len;
    }
  }

  playStep(t, n, at, len) {
    const bar = Math.floor(n / 16), s = n % 16;
    const scale = SCALES[t.scale];
    const note = (deg) => t.root + scale[((deg % 7) + 7) % 7] + 12 * Math.floor(deg / 7);
    const chord = t.chords[bar % t.chords.length];
    const bus = this.musicBus;

    const bass = t.bass[s];
    if (bass !== '.') {
      const f = midi(note(chord + parseInt(bass, 36)) - 24);
      this.tone(f, f, len * 1.8, { type: 'triangle', vol: 0.5, at, bus });
      this.tone(f, f, len * 1.2, { type: 'sawtooth', vol: 0.12, at, bus, cutoff: 600 });
    }
    if (s === 0 && t.pad) {
      for (const d of [0, 2, 4]) {
        const f = midi(note(chord + d));
        this.tone(f, f * 1.003, len * 16, { type: 'sawtooth', vol: 0.055, at, bus, cutoff: 900 });
      }
    }
    if (t.arp && s % 2 === 0) {
      const f = midi(note(chord + [0, 2, 4, 7][s / 2 % 4]) + 12);
      this.tone(f, f, len * 1.3, { vol: 0.045, at, bus, cutoff: 2600 }).connect(this.echo);
    }
    // The melody rests on the first pass so each loop builds up.
    const phrase = t.lead[bar % t.lead.length];
    if (bar >= t.chords.length && phrase[s] !== '.') {
      let hold = 1;
      while (s + hold < 16 && phrase[s + hold] === '.' && hold < 5) hold++;
      const f = midi(note(parseInt(phrase[s], 36)) + 12);
      this.tone(f, f, len * (hold + 0.6), { vol: 0.12, at, bus, cutoff: 2800 }).connect(this.echo);
      this.tone(f * 1.006, f * 1.006, len * hold, { type: 'sawtooth', vol: 0.06, at, bus, cutoff: 2000 });
    }
    if (t.kick[s] === 'x') this.tone(150, 42, 0.13, { type: 'sine', vol: 0.75, at, bus });
    if (t.snare[s] === 'x') this.noise(0.13, 1400, { vol: 0.28, at, type: 'highpass', bus });
    if (t.hat[s] === 'x') this.noise(0.035, 7500, { vol: 0.13, at, type: 'highpass', bus });
  }
}
