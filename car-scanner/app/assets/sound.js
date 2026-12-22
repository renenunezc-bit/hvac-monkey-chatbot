// Makes an engine sound from scratch (no recordings) and bends it to follow RPM.
(function (root) {
  'use strict';
  const BASE_RPM = 3000, CYCLES = 8;
  const ENGINES = {
    f40: { name: 'F40 twin-turbo V8', cylinders: 8, uneven: 0.30, ring: 520, decay: 0.0032, body: 190, bright: 1500, turbo: 0.05, blowoff: 0.15, idle: 1000, top: 7750 },
    v12: { name: 'Ferrari-style V12', cylinders: 12, uneven: 0.10, ring: 980, decay: 0.0020, body: 320, bright: 2600, turbo: 0, idle: 1000, top: 8500 },
    civic: { name: 'Civic-style turbo four', cylinders: 4, uneven: 0.12, ring: 330, decay: 0.0042, body: 240, bright: 1900, turbo: 0.09, blowoff: 0.5, idle: 800, top: 7000 },
    // bank: an LS fires its two sides in an uneven left/right order, which makes the burble.
    ls: { name: 'LS V8, Flowmaster-style', cylinders: 8, uneven: 0.12, bank: [1, 0.4, 1, 0.4, 0.4, 1, 1, 0.4], ring: 130, decay: 0.0075, body: 95, bright: 420, dark: 0.45, turbo: 0, idle: 700, top: 6600 }
  };

  // Maps an ordinary car's 700-6000 rpm onto the sports car's idle-to-redline range.
  const mapRpm = (engine, rpm) => rpm < 300 ? 0
    : Math.min(engine.top, Math.max(engine.idle * 0.8, engine.idle + (rpm - 700) * (engine.top - engine.idle) / 5300));

  // A few engine cycles at 3000 rpm: one decaying burst per cylinder firing.
  function drawLoop(engine, rate) {
    const cycle = Math.round(rate * 120 / BASE_RPM), data = new Float32Array(cycle * CYCLES);
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
    const strength = Array.from({ length: engine.cylinders }, (_, i) => (engine.bank ? engine.bank[i] : 1) + engine.uneven * (i % 2 ? -0.5 : 0.5) + engine.uneven * 0.5 * rnd());
    const length = Math.round(engine.decay * 6 * rate);
    for (let c = 0; c < CYCLES; c++) for (let k = 0; k < engine.cylinders; k++) {
      const at = Math.round((c + k / engine.cylinders) * cycle), amp = strength[k] * (1 + 0.08 * rnd());
      for (let i = 0; i < length; i++) {
        const t = i / rate, env = Math.exp(-t / engine.decay) * Math.min(1, i / 12);
        data[(at + i) % data.length] += amp * env * (Math.cos(2 * Math.PI * engine.ring * t) + 0.12 * rnd());
      }
    }
    let mean = 0, peak = 0;
    for (const v of data) mean += v / data.length;
    for (let i = 0; i < data.length; i++) { data[i] -= mean; peak = Math.max(peak, Math.abs(data[i])); }
    for (let i = 0; i < data.length; i++) data[i] /= peak;
    return data;
  }

  class EngineSound {
    constructor(ctx, key) {
      const e = this.engine = ENGINES[key]; this.ctx = ctx; this.last = 0; this.pull = 0;
      const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
      const filter = (type, f, q, db) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; if (db) n.gain.value = db; return n; };
      const loop = (data) => {
        const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.copyToChannel(data, 0);
        const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s;
      };
      this.main = loop(drawLoop(e, ctx.sampleRate)); this.main.playbackRate.value = e.idle / BASE_RPM;
      const grit = ctx.createWaveShaper();
      grit.curve = Float32Array.from({ length: 513 }, (_, i) => Math.tanh((i / 256 - 1) * 2.2));
      this.tone = filter('lowpass', 900, 0.8);
      const body = filter('peaking', e.body, 1, 7), bite = filter('peaking', e.bright, 1.2, 6);
      this.out = gain(0); this.master = gain(0.55);
      const limiter = ctx.createDynamicsCompressor(); limiter.threshold.value = -10; limiter.ratio.value = 12;
      this.main.connect(grit).connect(body).connect(bite).connect(this.tone).connect(this.out);
      const hiss = new Float32Array(ctx.sampleRate); for (let i = 0; i < hiss.length; i++) hiss[i] = Math.random() * 2 - 1;
      this.noise = loop(hiss); this.air = filter('bandpass', 1200, 0.7); this.airGain = gain(0);
      this.noise.connect(this.air).connect(this.airGain).connect(this.out);
      this.vent = filter('bandpass', 3200, 0.6); this.ventGain = gain(0); this.boost = 0;
      this.noise.connect(this.vent).connect(this.ventGain).connect(limiter);
      this.whistle = ctx.createOscillator(); this.whistleGain = gain(0); this.whistle.start();
      this.whistle.connect(this.whistleGain).connect(this.out);
      this.out.connect(limiter).connect(this.master).connect(ctx.destination);
    }
    // smooth = seconds to glide; about the time between readings hides the steps.
    set(rpm, smooth = 0.12, when = this.ctx.currentTime) {
      const e = this.engine, r = mapRpm(e, rpm);
      const to = (param, v, s = smooth) => param.setTargetAtTime(v, when, s);
      if (!r) { to(this.out.gain, 0, 0.1); this.last = this.boost = 0; return; }
      const change = this.last ? rpm - this.last : 0; this.last = rpm;
      this.pull = this.pull * 0.6 + Math.max(-1, Math.min(1, change / 250)) * 0.4; // + speeding up, - slowing down
      const x = Math.max(0, (r - e.idle) / (e.top - e.idle)), push = Math.max(0, this.pull);
      to(this.main.playbackRate, r / BASE_RPM);
      to(this.tone.frequency, (900 + x * 5200 + push * 2500 + Math.min(0, this.pull) * 400) * (e.dark || 1));
      // Turbo cars: pressure builds while revving up and vents when the gas is let go.
      if (change > 0) this.boost = Math.min(1, this.boost + change / 1500);
      else if (change < -60 && this.boost > 0.5) {
        if (e.blowoff) {
          this.ventGain.gain.setTargetAtTime(e.blowoff * this.boost, when, 0.015);
          this.ventGain.gain.setTargetAtTime(0, when + 0.09, 0.13);
        }
        this.boost = 0;
      } else this.boost *= 0.97;
      to(this.out.gain, 0.4 + 0.45 * x + 0.2 * this.pull * (this.pull > 0 ? 1 : 0.6));
      to(this.airGain.gain, 0.02 + 0.07 * x + 0.05 * push); to(this.air.frequency, 900 + 2600 * x);
      to(this.whistle.frequency, 2200 + 5200 * x, 0.35); to(this.whistleGain.gain, e.turbo * x * (0.3 + push), 0.35);
    }
    quiet() { this.last = this.boost = 0; this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); }
    stop() { for (const n of [this.main, this.noise, this.whistle]) n.stop(); this.master.disconnect(); }
  }
  const api = { EngineSound, ENGINES, mapRpm, drawLoop };
  if (typeof module !== 'undefined') module.exports = api; else root.Sound = api;
})(this);
