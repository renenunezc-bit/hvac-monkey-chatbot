// Makes an engine sound from scratch (no recordings) and bends it to follow RPM.
(function (root) {
  'use strict';
  const BASE_RPM = 3000, CYCLES = 8;
  const ENGINES = {
    f40: { name: 'F40 twin-turbo V8', cylinders: 8, uneven: 0.30, ring: 520, decay: 0.0032, body: 190, bright: 1500, turbo: 0.05, blowoff: 0.15, idle: 1000, top: 7750 },
    v12: { name: 'Ferrari-style V12', cylinders: 12, uneven: 0.10, ring: 980, decay: 0.0020, body: 320, bright: 2600, turbo: 0, idle: 1000, top: 8500 },
    civic: { name: 'Civic-style turbo four', cylinders: 4, uneven: 0.12, ring: 330, decay: 0.0042, body: 240, bright: 1900, turbo: 0.09, blowoff: 0.5, idle: 800, top: 7000 },
    // bank: an LS fires its two sides in an uneven left/right order, which makes the burble.
    ls: { name: 'LS V8, Flowmaster-style', cylinders: 8, uneven: 0.12, bank: [1, 0.4, 1, 0.4, 0.4, 1, 1, 0.4], ring: 130, decay: 0.0075, body: 95, bright: 420, dark: 0.45, turbo: 0, idle: 700, top: 6600 },
    // The same LS with one big turbo: a lower whistle than the Civic's.
    lsturbo: { name: 'Turbo LS V8', cylinders: 8, uneven: 0.12, bank: [1, 0.4, 1, 0.4, 0.4, 1, 1, 0.4], ring: 130, decay: 0.0075, body: 95, bright: 420, dark: 0.45, turbo: 0.4, whistle: [1700, 3900], rush: 0.2, blowoff: 0.9, boostFrom: 2000, idle: 700, top: 6600 },
    // solo: turbo noises only, no engine underneath.
    turbo: { name: 'Civic turbo, no engine', solo: true, cylinders: 4, uneven: 0, ring: 330, decay: 0.004, body: 240, bright: 1900, turbo: 0.5, whistle: [2400, 5200], rush: 0.22, blowoff: 0.9, boostFrom: 2000, twoStep: [1750, 2350], idle: 800, top: 7000 }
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

  // A pretend turbo. Boost (0-1) starts at 2,000 rpm, takes time to build, and depends on
  // how hard the engine is working (load, 0-100) or, failing that, how fast it revs up.
  class BoostModel {
    constructor(from = 2000) { this.from = from; this.reset(); }
    reset() { this.boost = 0; this.rpm = this.when = this.load = null; }
    // Returns how much boost was dumped if the gas was just let go, otherwise 0.
    step(rpm, when, load) {
      const clamp = (v) => Math.max(0, Math.min(1, v));
      const dt = this.when == null ? 0.12 : Math.max(0.03, Math.min(0.5, when - this.when));
      const rate = this.rpm == null ? 0 : (rpm - this.rpm) / dt;
      const eased = load != null && this.load != null && this.load - load > 20 && load < 35;
      const lifted = eased || (rate < -400 && (load == null || load < 35));
      this.rpm = rpm; this.when = when; if (load != null) this.load = load;
      if (lifted && this.boost > 0.2) { const dumped = this.boost; this.boost = 0; return dumped; }
      const effort = lifted ? 0 : Math.max(load == null ? 0 : clamp((load - 30) / 45), clamp(rate / 1500));
      const goal = rpm < this.from ? 0 : effort * clamp(0.4 + (rpm - this.from) / 1700);
      this.boost += (goal - this.boost) * (1 - Math.exp(-dt / (goal > this.boost ? 0.45 : 0.6)));
      if (rpm < this.from) this.boost = Math.min(this.boost, 0.2); // too low to hold real pressure
      return 0;
    }
  }

  // One second of exhaust bangs, about 14 with uneven timing, for the two-step.
  function drawPops(rate) {
    const data = new Float32Array(rate), count = 14;
    for (let k = 0; k < count; k++) {
      const at = Math.round((k + 0.35 * Math.random()) / count * rate), amp = 0.55 + 0.45 * Math.random();
      let low = 0;
      for (let i = 0; i < rate * 0.09; i++) {
        const t = i / rate; low += 0.25 * (Math.random() * 2 - 1 - low);
        data[(at + i) % rate] += amp * (1.6 * low * Math.exp(-t / 0.014) + 0.7 * Math.sin(2 * Math.PI * 105 * t) * Math.exp(-t / 0.022));
      }
    }
    return data.map((v) => Math.tanh(v * 1.5));
  }

  class EngineSound {
    constructor(ctx, key, out = ctx.destination) {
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
      if (!e.solo) this.main.connect(grit).connect(body).connect(bite).connect(this.tone).connect(this.out);
      const hiss = new Float32Array(ctx.sampleRate); for (let i = 0; i < hiss.length; i++) hiss[i] = Math.random() * 2 - 1;
      this.noise = loop(hiss); this.air = filter('bandpass', 1200, 0.7); this.airGain = gain(0);
      this.noise.connect(this.air).connect(this.airGain).connect(this.out);
      this.vent = filter('bandpass', 3200, 0.6); this.ventGain = gain(0); this.boost = 0;
      this.noise.connect(this.vent).connect(this.ventGain).connect(limiter);
      this.gate = filter('bandpass', 650, 0.8); this.gateGain = gain(0);
      this.noise.connect(this.gate).connect(this.gateGain).connect(this.out);
      this.model = new BoostModel(e.boostFrom); this.popping = false; this.heldSince = null;
      if (e.twoStep) { this.pops = loop(drawPops(ctx.sampleRate)); this.popGain = gain(0); this.pops.connect(this.popGain).connect(limiter); }
      this.whistle = ctx.createOscillator(); this.whistleGain = gain(0); this.whistle.start();
      this.whistle.connect(this.whistleGain).connect(this.out);
      this.out.connect(limiter).connect(this.master).connect(out);
    }
    // Turbo with no engine under it, plus the two-step.
    setTurbo(rpm, when, parked, load) {
      const e = this.engine, to = (param, v, s) => param.setTargetAtTime(v, when, s);
      const change = this.last ? rpm - this.last : 0; this.last = rpm;
      const holding = parked && rpm >= e.twoStep[0] && rpm <= e.twoStep[1] && Math.abs(change) < 150;
      if (!holding) this.heldSince = null; else if (this.heldSince == null) this.heldSince = when;
      this.twoStep(holding && when - this.heldSince >= 0.3, when);
      to(this.out.gain, 0.95, 0.05);
      this.turboNoise(rpm, when, load);
    }
    // Whistle, wastegate and blow-off, all driven by the boost model.
    turboNoise(rpm, when, load) {
      const e = this.engine, to = (param, v, s) => param.setTargetAtTime(v, when, s);
      const vented = this.model.step(rpm, when, load);
      this.boost = this.model.boost;
      if (vented) { // throttle shuts: blow-off valve dumps the pressure
        this.ventGain.gain.setTargetAtTime(e.blowoff * (0.3 + 0.7 * vented), when, 0.015);
        this.ventGain.gain.setTargetAtTime(0, when + 0.08 + 0.12 * vented, 0.13);
      }
      const b = this.boost < 0.03 ? 0 : this.boost;
      to(this.whistleGain.gain, rpm < e.boostFrom ? 0 : e.turbo * Math.pow(b, 1.3), 0.12);
      to(this.whistle.frequency, e.whistle[0] + e.whistle[1] * b, b ? 0.15 : 0.35);
      to(this.airGain.gain, rpm < e.boostFrom ? 0 : e.rush * b, 0.12); to(this.air.frequency, 1200 + 2400 * b, 0.15);
      to(this.gateGain.gain, b > 0.85 ? 0.35 : 0, 0.08); // wastegate opens at full boost
    }
    // smooth = seconds to glide; about the time between readings hides the steps.
    // parked = false keeps the two-step quiet, so cruising at 2,000 rpm doesn't set it off.
    set(rpm, smooth = 0.12, when = this.ctx.currentTime, parked = true, load = null) {
      const e = this.engine, r = mapRpm(e, rpm);
      const to = (param, v, s = smooth) => param.setTargetAtTime(v, when, s);
      if (!r) { to(this.out.gain, 0, 0.1); this.gateGain.gain.setTargetAtTime(0, when, 0.05); this.last = this.boost = 0; this.model.reset(); this.twoStep(false, when); return; }
      if (e.solo) { this.setTurbo(rpm, when, parked, load); return; }
      const change = this.last ? rpm - this.last : 0; this.last = rpm;
      this.pull = this.pull * 0.6 + Math.max(-1, Math.min(1, change / 250)) * 0.4; // + speeding up, - slowing down
      const x = Math.max(0, (r - e.idle) / (e.top - e.idle)), push = Math.max(0, this.pull);
      to(this.main.playbackRate, r / BASE_RPM);
      to(this.tone.frequency, (900 + x * 5200 + push * 2500 + Math.min(0, this.pull) * 400) * (e.dark || 1));
      to(this.out.gain, 0.4 + 0.45 * x + 0.2 * this.pull * (this.pull > 0 ? 1 : 0.6));
      if (e.boostFrom) { this.turboNoise(rpm, when, load); return; }
      // Simpler turbo for the F40 and Civic: pressure builds while revving up and vents when the gas is let go.
      if (change > 0) this.boost = Math.min(1, this.boost + change / 1500);
      else if (change < -60 && this.boost > 0.5) {
        if (e.blowoff) {
          this.ventGain.gain.setTargetAtTime(e.blowoff * this.boost, when, 0.015);
          this.ventGain.gain.setTargetAtTime(0, when + 0.09, 0.13);
        }
        this.boost = 0;
      } else this.boost *= 0.97;
      to(this.airGain.gain, 0.02 + 0.07 * x + 0.05 * push); to(this.air.frequency, 900 + 2600 * x);
      to(this.whistle.frequency, 2200 + 5200 * x, 0.35); to(this.whistleGain.gain, e.turbo * x * (0.3 + push), 0.35);
    }
    twoStep(on, when) {
      if (!this.pops || on === this.popping) return;
      this.popping = on; this.popGain.gain.setTargetAtTime(on ? 0.9 : 0, when, 0.02);
      if (!on) this.heldSince = null;
    }
    mute(on) { this.master.gain.setTargetAtTime(on ? 0 : 0.55, this.ctx.currentTime, 0.05); }
    quiet() { this.last = this.boost = 0; this.model.reset(); this.twoStep(false, this.ctx.currentTime); this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1); }
    stop() { for (const n of [this.main, this.noise, this.whistle, this.pops]) if (n) n.stop(); this.master.disconnect(); }
  }
  const api = { EngineSound, BoostModel, ENGINES, mapRpm, drawLoop };
  if (typeof module !== 'undefined') module.exports = api; else root.Sound = api;
})(this);
