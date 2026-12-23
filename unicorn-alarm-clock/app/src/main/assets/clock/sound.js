"use strict";
// All sound effects, the dance-party beat and the sleep sounds are synthesized here,
// so the app needs no audio files and works offline.

const Sound = (() => {
  let ctx = null, master = null, noiseBuf = null;

  function ac() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) { ctx = null; }
    return ctx;
  }
  // Browsers need one tap before audio can start.
  document.addEventListener("pointerdown", () => ac(), { passive: true });

  function noise() {
    if (noiseBuf) return noiseBuf;
    const c = ac(); if (!c) return null;
    noiseBuf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0; // gentle pink-ish noise
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526;
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
    }
    return noiseBuf;
  }

  function tone(freq, start, dur, { type = "sine", vol = 0.2, attack = 0.005, out = null } = {}) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(out || master);
    o.start(start); o.stop(start + dur + 0.05);
  }

  // ---- Little effects -------------------------------------------------------
  const sfx = {
    pop() { const c = ac(); if (!c) return; const t = c.currentTime; tone(520, t, 0.12, { type: "triangle", vol: 0.25 }); tone(780, t + 0.04, 0.1, { vol: 0.15 }); },
    ding() { const c = ac(); if (!c) return; const t = c.currentTime; tone(1046, t, 0.5, { vol: 0.2 }); tone(1568, t + 0.08, 0.6, { vol: 0.14 }); },
    coin() { const c = ac(); if (!c) return; const t = c.currentTime; tone(988, t, 0.08, { type: "square", vol: 0.08 }); tone(1319, t + 0.07, 0.25, { type: "square", vol: 0.08 }); },
    bop() {
      const c = ac(); if (!c) return; const t = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.18);
      g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.25);
    },
    fanfare() {
      const c = ac(); if (!c) return; const t = c.currentTime;
      [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.36], [784, 0.52], [1046, 0.64]].forEach(([f, d]) =>
        tone(f, t + d, d > 0.6 ? 0.8 : 0.22, { type: "triangle", vol: 0.18 }));
    },
    whoosh() {
      const c = ac(), nb = noise(); if (!c || !nb) return; const t = c.currentTime;
      const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = nb; f.type = "bandpass"; f.Q.value = 2;
      f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.35);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.45);
    },
  };

  // ---- Dance party beat (original 4-bar loop, 118 BPM) ----------------------
  let beatTimer = null, beatStep = 0, beatNext = 0, onBeat = null;
  const BPM = 118, STEP = 60 / BPM / 4;
  const BASS = [45, 45, 52, 52, 41, 41, 48, 50];             // MIDI notes, one per half bar
  const LEAD = [76, 0, 79, 0, 81, 79, 76, 0, 74, 0, 76, 0, 72, 0, 74, 76,
                76, 0, 79, 0, 84, 83, 81, 0, 79, 0, 76, 0, 74, 76, 72, 0];
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  function kick(t) {
    const c = ac(); const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.7, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
  }
  function hit(t, hp, dur, vol) {
    const c = ac(), nb = noise(); if (!nb) return;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = nb; f.type = "highpass"; f.frequency.value = hp;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
  }
  function scheduleBeat() {
    const c = ac(); if (!c) return;
    while (beatNext < c.currentTime + 0.15) {
      const s = beatStep % 64, t = beatNext;
      if (s % 4 === 0) kick(t);
      if (s % 8 === 4) hit(t, 1500, 0.18, 0.5);          // clap
      if (s % 2 === 1) hit(t, 7000, 0.04, 0.18);         // hat
      if (s % 8 === 0) tone(midi(BASS[(s / 8) | 0]), t, STEP * 7, { type: "sawtooth", vol: 0.09, attack: 0.01 });
      const lead = LEAD[s % 32];
      if (lead && s >= 16) tone(midi(lead), t, STEP * 1.8, { type: "square", vol: 0.05 });
      if (s % 4 === 0 && onBeat) { const delay = Math.max(0, (t - c.currentTime) * 1000); setTimeout(() => onBeat && onBeat(s), delay); }
      beatNext += STEP; beatStep++;
    }
  }
  function startBeat(cb) {
    const c = ac(); if (!c) return;
    stopBeat(); onBeat = cb; beatStep = 0; beatNext = c.currentTime + 0.05;
    beatTimer = setInterval(scheduleBeat, 40); scheduleBeat();
  }
  function stopBeat() { clearInterval(beatTimer); beatTimer = null; onBeat = null; }

  // ---- Sleep sounds ---------------------------------------------------------
  let sleepNodes = [], sleepGain = null, lullabyTimer = null;
  function stopSleep(fadeSec = 1.5) {
    clearInterval(lullabyTimer); lullabyTimer = null;
    const c = ctx, nodes = sleepNodes, g = sleepGain;
    sleepNodes = []; sleepGain = null;
    if (!c || !g) return;
    g.gain.cancelScheduledValues(c.currentTime);
    g.gain.setValueAtTime(g.gain.value, c.currentTime);
    g.gain.linearRampToValueAtTime(0, c.currentTime + fadeSec);
    setTimeout(() => nodes.forEach((n) => { try { n.stop ? n.stop() : n.disconnect(); } catch (e) { /* done */ } }), fadeSec * 1000 + 100);
  }
  function setSleepVolume(v) { if (sleepGain && ctx) sleepGain.gain.setTargetAtTime(v, ctx.currentTime, 0.3); }

  function startSleep(kind, volume = 0.6) {
    const c = ac(), nb = noise(); if (!c || !nb) return;
    stopSleep(0.3);
    sleepGain = c.createGain(); sleepGain.gain.value = 0; sleepGain.connect(master);
    sleepGain.gain.linearRampToValueAtTime(volume, c.currentTime + 3);
    const src = () => { const s = c.createBufferSource(); s.buffer = nb; s.loop = true; sleepNodes.push(s); return s; };

    if (kind === "rain") {
      const s = src(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2800;
      const f2 = c.createBiquadFilter(); f2.type = "highpass"; f2.frequency.value = 400;
      s.connect(f2); f2.connect(f); f.connect(sleepGain); s.start();
      // soft drops
      lullabyTimer = setInterval(() => {
        for (let i = 0; i < 3; i++) tone(2000 + Math.random() * 3000, c.currentTime + Math.random() * 0.3, 0.03, { vol: 0.015, out: sleepGain });
      }, 300);
    } else if (kind === "ocean") {
      const s = src(), f = c.createBiquadFilter(), wave = c.createGain();
      f.type = "lowpass"; f.frequency.value = 700;
      const lfo = c.createOscillator(), lfoGain = c.createGain();
      lfo.frequency.value = 0.09; lfoGain.gain.value = 0.45; wave.gain.value = 0.55;
      lfo.connect(lfoGain); lfoGain.connect(wave.gain);
      const lfo2 = c.createOscillator(), lfo2g = c.createGain();
      lfo2.frequency.value = 0.09; lfo2g.gain.value = 400; lfo2.connect(lfo2g); lfo2g.connect(f.frequency);
      s.connect(f); f.connect(wave); wave.connect(sleepGain);
      s.start(); lfo.start(); lfo2.start(); sleepNodes.push(lfo, lfo2);
    } else if (kind === "fan") {
      const s = src(), f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 1200;
      s.connect(f); f.connect(sleepGain); s.start();
    } else { // lullaby: slow original music-box melody with a soft echo
      const delay = c.createDelay(), fb = c.createGain(), wet = c.createGain();
      delay.delayTime.value = 0.42; fb.gain.value = 0.35; wet.gain.value = 0.4;
      delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(sleepGain);
      const out = c.createGain(); out.connect(sleepGain); out.connect(delay);
      const melody = [72, 76, 79, 76, 77, 74, 71, 74, 72, 76, 79, 84, 83, 79, 76, 0,
                      77, 81, 84, 81, 79, 76, 72, 76, 74, 77, 79, 76, 72, 0, 0, 0];
      let i = 0;
      const play = () => {
        const n = melody[i % melody.length]; i++;
        const t = c.currentTime + 0.02;
        if (n) { tone(midi(n), t, 1.6, { vol: 0.12, out }); tone(midi(n) * 2, t, 0.8, { vol: 0.03, out }); }
        if (i % 4 === 1) tone(midi(n ? n - 24 : 48), t, 2.2, { type: "triangle", vol: 0.05, out });
      };
      play(); lullabyTimer = setInterval(play, 620);
      sleepNodes.push(out, delay);
    }
  }

  return { ac, sfx, startBeat, stopBeat, startSleep, stopSleep, setSleepVolume };
})();
