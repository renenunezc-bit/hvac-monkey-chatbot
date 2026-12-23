(function () {
  'use strict';
  const { Elm, hex2 } = window.Car;
  const $ = (id) => document.getElementById(id);
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fill = (box, ...kids) => { box.textContent = ''; box.append(...kids); }; // older car stereos lack replaceChildren
  const native = window.Native || null; // the phone's Bluetooth, when running as the app

  let elm = null, page = 'connect', metric = false, report = '', session = 0, liveRun = 0, busy = false, demo = false;
  const logLines = [];

  const status = (t) => { $('status').textContent = t; };
  const log = (dir, text) => {
    logLines.push(new Date().toTimeString().slice(0, 8) + ' ' + dir + ' ' + text);
    if (logLines.length > 1500) logLines.shift();
    if (page === 'log') $('log').textContent = logLines.slice(-300).join('\n');
  };
  const share = (text) => { if (native) native.share(text); else console.log(text); };

  function show(next) {
    page = next;
    for (const s of document.querySelectorAll('main section')) s.hidden = s.id !== 'page-' + next;
    for (const b of $('tabs').children) { if (b.dataset.page === next) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    $('tabs').hidden = $('disconnect').hidden = next === 'connect';
    if (next === 'log') $('log').textContent = logLines.slice(-300).join('\n');
    liveRun++;
    if (next === 'live') live(liveRun);
    document.body.classList.toggle('dash', next === 'dash');
    if (next === 'engine' || next === 'dash') engine(liveRun); else hush();
    if (next === 'dash') animate(liveRun);
  }

  // ---- connecting ----
  async function begin(transport, name) {
    const mine = ++session;
    elm = new Elm(transport, log);
    status('Finding your car… this can take 20 seconds');
    try {
      await elm.start();
      if (mine !== session) return;
      status('Connected to ' + name);
      fill($('results')); $('after-read').hidden = true; fill($('check-results')); fill($('tiles')); stats = {};
      dash.reset();
      const able = elm.livePids().map((p) => p.id);
      dash.has = (id) => id === 'volts' || able.includes(id);
      dash.build(); labels(); show(home());
    } catch (e) {
      if (mine === session) end(e.message);
    }
  }
  function end(message) {
    session++;
    if (elm) elm.close(message);
    elm = null;
    if (native && !demo) native.disconnect();
    demo = false; $('demo').hidden = $('pedals').hidden = $('drive').hidden = true; demoCar = null; soundOff();
    if ($('confirm').open) $('confirm').close();
    for (const b of $('devices').children) b.disabled = false;
    status(message || 'Not connected');
    show('connect');
  }

  const likely = /obd|elm|v-?link|vgate|ymobd|viabecs|car|scan/i;
  const seen = new Map();
  function addDevice(d) {
    const old = seen.get(d.address);
    if (old && (old.dataset.named || !d.name)) return;
    if (old) old.remove();
    const b = make('button', 'item');
    b.append(make('span', '', d.name || 'Unnamed device'), make('small', '', d.paired ? 'Paired' : d.address));
    if (d.name) b.dataset.named = '1';
    b.onclick = () => {
      for (const x of $('devices').children) x.disabled = true;
      status('Connecting to ' + (d.name || d.address) + '…');
      pending = d.name || 'adapter';
      native.connect(d.address);
    };
    seen.set(d.address, b);
    if (likely.test(d.name || '')) $('devices').prepend(b); else $('devices').append(b);
  }
  let pending = 'adapter';

  window.onNative = (type, data) => {
    if (type === 'device') addDevice(JSON.parse(data));
    else if (type === 'status') { if (!elm) status(data); }
    else if (type === 'log') log('*', data);
    else if (type === 'mute') { muted = !!data; if (voice) voice.mute(muted); }
    else if (type === 'connected') begin({ write: (t) => native.write(t) }, pending);
    else if (type === 'data') { if (elm && !demo) elm.receive(data); }
    else if (type === 'closed') { if (!demo) end(data); }
  };
  // Phone's Back button. true = handled here.
  window.onBack = () => {
    if ($('confirm').open) { $('confirm').close(); return true; }
    if (page !== 'connect' && page !== home()) { show(home()); return true; }
    return false;
  };

  $('search').onclick = () => {
    if (!native) { status('Bluetooth only works in the phone app. Try the pretend car.'); return; }
    seen.clear(); fill($('devices')); native.search();
  };
  $('practice').onclick = () => {
    if (native) native.disconnect();
    demo = true; $('demo').hidden = $('pedals').hidden = $('drive').hidden = false;
    let mine;
    const car = new window.DemoCar((t) => mine.receive(t)); demoCar = car;
    const p = begin(car, 'the pretend car'); mine = elm; return p;
  };
  $('disconnect').onclick = () => end('Not connected');

  // ---- codes ----
  const ecuName = (ecu) => ({ '7E8': 'Engine computer', '7E9': 'Transmission computer', '18DAF110': 'Engine computer' }[ecu] || 'Computer ' + ecu);
  async function task(button, label, work) {
    if (busy || !elm) return;
    busy = true; const mine = session, old = button.textContent;
    button.disabled = true; button.textContent = label;
    try { await work(() => mine === session); } finally { busy = false; button.disabled = false; button.textContent = old; }
  }
  const lost = (e) => e.code === 'CLOSED' || e.code === 'TIMEOUT';

  const readAll = (current) => (async () => {
    const out = document.createDocumentFragment(), lines = [];
    const say = (text) => lines.push(text);
    const heading = (t) => { out.append(make('h2', '', t)); say('\n' + t); };
    const note = (t, cls) => { out.append(make('p', 'message ' + (cls || ''), t)); say(t); };
    say((demo ? 'PRACTICE MODE - NOT A REAL CAR\n' : '') + 'Car scan, ' + new Date().toLocaleString());
    const optional = async (f) => { try { return await f(); } catch (e) { if (lost(e)) throw e; return null; } };
    try {
      const vin = await optional(() => elm.readVin());
      const volts = await optional(() => elm.readVoltage());
      const state = await optional(() => elm.readStatus());
      const info = [vin ? 'VIN ' + vin : 'VIN not reported', volts != null ? 'Battery ' + volts.toFixed(1) + ' V' : null].filter(Boolean).join(' · ');
      out.append(make('p', 'message', info)); say(info);
      if (state) note('Check engine light: ' + (state.light ? 'ON' : 'off'), state.light ? 'warn' : 'ok');

      for (const [service, title, none] of [
        [3, 'Stored codes', 'No stored codes.'], [7, 'Pending codes', 'No pending codes.'], [10, 'Permanent codes', 'No permanent codes.']]) {
        let list = null, problem = '';
        try { list = await elm.readCodes(service); } catch (e) { if (lost(e)) throw e; problem = e.code === 'NO_DATA' ? 'Your car did not report these.' : 'Could not read these: ' + e.message; }
        heading(title);
        if (!list) note(problem, service === 3 ? 'bad' : '');
        else if (!list.length) note(none, 'ok');
        else for (const { code, ecu } of list) {
          const card = make('div', 'code'), text = window.describeCode(code);
          card.append(make('b', '', code), make('small', '', ecuName(ecu)), make('div', '', text));
          out.append(card); say(code + ' (' + ecuName(ecu) + '): ' + text);
        }
      }
      const frame = await optional(() => elm.readFreezeFrame());
      if (frame) {
        heading('When ' + frame.code + ' was set');
        note(frame.readings.map(({ pid, value }) => { const [v, u] = convert(pid.kind, value); return pid.name + ' ' + v + (u ? ' ' + u : ''); }).join('\n') || 'No readings saved.');
        out.lastChild.style.whiteSpace = 'pre-line';
      }
      if (state && state.tests.length) {
        heading('Emissions self-tests');
        const waiting = state.tests.filter((t) => !t.ready).map((t) => t.name);
        note(waiting.length ? 'Not finished: ' + waiting.join(', ') : 'All finished.', waiting.length ? 'warn' : 'ok');
      }
    } catch (e) {
      if (!current()) return;
      fill(out); note(e.message, 'bad'); $('after-read').hidden = true; fill($('results'), out); return;
    }
    if (!current()) return;
    report = lines.join('\n'); fill($('results'), out); $('after-read').hidden = false;
  })();

  $('read').onclick = () => task($('read'), 'Reading…', readAll);
  $('share').onclick = () => share(report);
  $('share-log').onclick = () => share(logLines.join('\n'));
  $('clear').onclick = () => $('confirm').showModal();
  $('confirm-no').onclick = () => $('confirm').close();
  $('confirm-yes').onclick = () => {
    $('confirm').close();
    task($('clear'), 'Clearing…', async (current) => {
      let text, cls;
      try { await elm.clearCodes(); text = 'The car accepted the clear. Here is what it reports now.'; cls = 'ok'; }
      catch (e) { if (!current()) return; text = 'Codes were not confirmed as cleared. ' + e.message; cls = 'bad'; }
      if (!current()) return;
      if (cls === 'ok') await readAll(current);
      if (current()) { $('results').prepend(make('p', 'message ' + cls, text)); document.querySelector('main').scrollTop = 0; }
    });
  };

  // ---- engine screen: RPM and sound ----
  let audio = null, voice = null, choice = 'f40', demoCar = null;
  const hush = () => { if (voice) voice.quiet(); };
  // Where the sound plays. 'car' hands it to the phone as an ordinary music stream, which
  // Android Auto can pick up; 'phone' plays it directly, with less delay.
  const OUTPUTS = { auto: 'Automatic', car: 'Android Auto', phone: 'Phone' };
  let output = 'auto', carPath = false, pipe = null, muted = false;
  try { output = OUTPUTS[localStorage.getItem('output')] ? localStorage.getItem('output') : 'auto'; } catch (e) { /* keep the default */ }
  const wantCar = () => !!native && (output === 'car' || (output === 'auto' && native.androidAuto()));
  const showOutput = () => { $('output').textContent = 'Sound output: ' + OUTPUTS[output]; };
  function toPhone(floats) {
    if (!carPath || !voice) return;
    const pcm = new Int16Array(floats.length);
    for (let i = 0; i < floats.length; i++) pcm[i] = Math.max(-1, Math.min(1, floats[i])) * 32767;
    native.soundData(btoa(String.fromCharCode.apply(null, new Uint8Array(pcm.buffer))));
  }
  function soundOff() {
    if (voice) { voice.stop(); voice = null; if (native) native.soundStop(); }
    if (audio) audio.suspend();
    $('sound').setAttribute('aria-pressed', 'false'); $('sound').textContent = 'Start engine sound'; labels();
  }
  function soundOn() {
    audio = audio || new AudioContext({ latencyHint: 'interactive' });
    audio.resume();
    const car = wantCar();
    if (car && !pipe) {
      pipe = audio.createScriptProcessor(4096, 1, 1); // big pieces, so a busy screen doesn't cause clicks
      pipe.onaudioprocess = (e) => toPhone(e.inputBuffer.getChannelData(0));
      pipe.connect(audio.destination); // keeps it running; it plays nothing itself
    }
    if (voice) voice.stop(); else muted = false;
    carPath = car;
    if (native) native.soundStart(carPath, audio.sampleRate);
    voice = new window.Sound.EngineSound(audio, choice, carPath ? pipe : audio.destination);
    if (muted) voice.mute(true);
    $('sound').setAttribute('aria-pressed', 'true'); $('sound').textContent = 'Stop engine sound'; labels();
  }
  $('output').onclick = () => {
    const all = Object.keys(OUTPUTS); output = all[(all.indexOf(output) + 1) % all.length];
    try { localStorage.setItem('output', output); } catch (e) { /* not saved, still works */ }
    showOutput(); if (voice) soundOn();
  };
  showOutput();
  setInterval(() => { if (voice && wantCar() !== carPath) soundOn(); }, 3000); // Android Auto came or went
  $('sound').onclick = () => (voice ? soundOff() : soundOn());
  const picks = document.querySelectorAll('[data-engine]');
  const markPick = () => picks.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.engine === choice)));
  picks.forEach((b) => { b.onclick = () => { choice = b.dataset.engine; markPick(); if (voice) soundOn(); }; });
  markPick();
  document.addEventListener('visibilitychange', () => { if (document.hidden && !native) soundOff(); }); // the app keeps playing in the background
  for (const b of document.querySelectorAll('[data-gas]')) {
    const press = (rpm) => () => { if (demoCar) demoCar.gas = rpm; };
    b.onpointerdown = press(Number(b.dataset.gas));
    for (const e of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e, press(0));
    b.oncontextmenu = (e) => e.preventDefault();
  }

  function showRpm(rpm) {
    dash.rpm(rpm);
    $('rpm').textContent = rpm == null ? '–' : Math.round(rpm / 10) * 10;
    $('arc').style.strokeDasharray = (rpm == null ? 0 : Math.min(100, rpm / 80)) + ' 200';
  }
  // Boost gauge: the car's own pressure sensor, or the pretend turbo. Always labelled.
  let simulated = true; // starts simulated; the last choice is remembered
  try { simulated = localStorage.getItem('boost') !== 'real'; } catch (e) { /* keep the default */ }
  const model = new window.Sound.BoostModel();
  $('boost-box').onclick = () => {
    simulated = !useSim(); if (!simulated && !mapPid()) simulated = true;
    try { localStorage.setItem('boost', simulated ? 'simulated' : 'real'); } catch (e) { /* not saved, still works */ }
    model.reset(); showBoost(null);
  };
  const mapPid = () => elm && elm.livePids().find((p) => p.id === 0x0B);
  const useSim = () => simulated || !mapPid();
  function showBoost(psi) { // dial runs from -15 to 25 psi, zero at 37.5%
    const sim = useSim(); dash.boost(psi, sim, !!mapPid());
    const at = (v) => (Math.max(-15, Math.min(25, v)) + 15) * 2.5;
    $('boost').textContent = psi == null ? '–' : metric ? (psi * 0.0689476).toFixed(2) : (Math.abs(psi) < 0.05 ? 0 : psi).toFixed(1);
    $('boost-unit').textContent = metric ? 'bar boost' : 'psi boost';
    const from = Math.min(37.5, at(psi || 0)), length = Math.abs(at(psi || 0) - 37.5);
    $('boost-arc').style.strokeDasharray = '0 ' + from + ' ' + length + ' 200';
    $('boost-kind').className = sim ? 'sim' : '';
    $('boost-kind').textContent = sim ? (mapPid() ? 'SIMULATED · tap for real' : 'SIMULATED · car has no boost reading') : 'Real, from your car · tap for simulated';
  }

  // Runs behind both the dashboard and the engine screen. RPM is read every pass;
  // everything else shares one extra read per pass, most overdue first.
  async function engine(run) {
    const active = () => run === liveRun && elm;
    showRpm(null); showBoost(null); model.reset(); $('trend').textContent = 'Waiting for the engine…';
    const can = {}; for (const p of elm.livePids()) can[p.id] = p;
    const vals = {}, read = {};
    let slow = null, misses = 0, before = performance.now(), gap = 0.12, air = 101.3;
    if (can[0x33]) { try { air = await elm.readPid(can[0x33]); } catch (e) { if (!active()) return; } } // so boost reads right at altitude
    const get = (id) => id === 'volts' ? elm.readVoltage() : id === 'light' ? elm.readStatus().then((x) => x.light) : elm.readPid(can[id]);
    while (active()) {
      try {
        const rpm = await elm.readRpm();
        if (!active()) return;
        const now = performance.now();
        gap = gap * 0.8 + Math.min(0.5, (now - before) / 1000) * 0.2; before = now; misses = 0;
        // Compare with a trailing average so idle wobble doesn't flicker.
        slow = slow == null ? rpm : slow + (rpm - slow) * Math.min(1, gap / 0.5);
        const diff = rpm - slow;
        $('trend').textContent = rpm < 300 ? 'Engine is off' : diff > 60 ? '▲ Going up' : diff < -60 ? '▼ Going down' : 'Steady';
        showRpm(rpm);

        const wanted = {}, range = voice && voice.engine.twoStep;
        const want = (id, every) => { if (can[id] || id === 'volts' || id === 'light') wanted[id] = Math.min(every, wanted[id] || 99); };
        want(0x0B, 0.2);
        if (useSim() || (voice && voice.engine.boostFrom)) want(0x04, 0.25);
        if (useSim() && page !== 'dash') delete wanted[0x0B];
        if (range && rpm >= range[0] && rpm <= range[1]) want(0x0D, 1);
        if (page === 'dash') {
          want(0x0D, 0.3); want('light', 30);
          for (const id of dash.needs()) { want(id, id === 0x11 || id === 0x04 ? 0.5 : 3); }
          if (useSim()) delete wanted[0x0B];
        }
        let next = null, most = -1;
        for (const id in wanted) { const due = read[id] == null ? 1e9 : (now - read[id]) / 1000 / wanted[id]; if (due > most) { most = due; next = id; } }
        if (next != null && most >= 0.5) {
          read[next] = now;
          try { vals[next] = await get(next); } catch (e) { if (lost(e)) throw e; vals[next] = null; }
          if (!active()) return;
        }

        const kmh = vals[0x0D], load = can[0x04] ? vals[0x04] : null;
        if (useSim()) { model.step(rpm, now / 1000, load); showBoost(rpm < 300 ? 0 : model.boost * 15); }
        else if (vals[0x0B] !== undefined) showBoost(vals[0x0B] == null ? null : (vals[0x0B] - air) * 0.145038);
        if (page === 'dash') {
          dash.speed(kmh); dash.values(vals); dash.warn(vals.light);
        }
        // Two-step only when stopped. A car that can't report speed is treated as stopped.
        const parked = !can[0x0D] || (kmh != null && kmh < 3);
        if (voice) voice.set(rpm, Math.max(0.05, gap * 0.8), undefined, parked, load);
      } catch (e) {
        if (!active()) return;
        if (++misses >= 3 || lost(e)) {
          showRpm(null); showBoost(null); dash.speed(null); dash.values({}); hush(); slow = null;
          $('trend').textContent = lost(e) ? e.message : 'No RPM from the car. Is the engine on?';
        }
        if (lost(e)) { status(e.message); return; }
        await new Promise((r) => setTimeout(r, misses >= 3 ? 500 : 50));
      }
    }
  }

  // ---- dashboard ----
  const dash = new window.Dash($('dash'), (kind, v) => convert(kind, v));
  const saved = (() => { try { return Number(localStorage.getItem('redline')); } catch (e) { return 0; } })();
  if (saved >= 5500 && saved <= 9000) dash.redline = saved;
  const labels = () => {
    $('redline').textContent = 'Redline ' + dash.redline; $('dash-units').textContent = metric ? 'Use mph / °F' : 'Use km/h / °C';
    $('dash-sound').textContent = 'Sound: ' + (voice ? document.querySelector('[data-engine=' + choice + ']').textContent.replace(' + two-step', '') : 'off');
  };
  $('redline').onclick = () => {
    dash.redline = dash.redline >= 9000 ? 5500 : dash.redline + 500;
    try { localStorage.setItem('redline', dash.redline); } catch (e) { /* not saved, still works */ }
    dash.build(); labels();
  };
  $('dash-units').onclick = () => { $('units').onclick(); };
  $('dash-sound').onclick = () => $('sound').onclick();
  $('dash').onclick = (e) => { if (e.target.closest('#dash-boost')) $('boost-box').onclick(); };
  const drive = (on) => () => { if (demoCar) demoCar.driving = on; };
  $('drive').onpointerdown = drive(true);
  for (const e of ['pointerup', 'pointercancel', 'pointerleave']) $('drive').addEventListener(e, drive(false));
  $('drive').oncontextmenu = (e) => e.preventDefault();
  window.addEventListener('resize', () => { if (dash.wide !== (window.innerWidth > window.innerHeight)) dash.build(); });
  function animate(run) {
    let then = performance.now();
    const step = (now) => { if (run !== liveRun || page !== 'dash') return; dash.frame(Math.min(0.1, Math.max(0, now - then) / 1000)); then = now; requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  const home = () => (window.innerWidth > window.innerHeight ? 'dash' : 'engine'); // stereo opens on the dash

  // ---- live data ----
  function convert(kind, v) {
    const n = (x, d = 0) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);
    switch (kind) {
      case 'rpm': return [n(v), 'rpm'];
      case 'percent': return [n(v), '%'];
      case 'volts': return [n(v, 2).replace(/0$/, ''), 'V'];
      case 'degrees': return [n(v, 1), '°'];
      case 'flow': return [n(v, 1), 'g/s'];
      case 'seconds': return [Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0'), 'min'];
      case 'temp': return metric ? [n(v), '°C'] : [n(v * 9 / 5 + 32), '°F'];
      case 'speed': return metric ? [n(v), 'km/h'] : [n(v * 0.621371), 'mph'];
      case 'distance': return metric ? [n(v), 'km'] : [n(v * 0.621371), 'mi'];
      case 'pressure': return metric ? [n(v), 'kPa'] : [n(v * 0.145038, 1), 'psi'];
      case 'boost': return metric ? [n(v * 0.0689476, 2), 'bar'] : [n(v, 1), 'psi'];
      case 'fuelrate': return metric ? [n(v, 1), 'L/h'] : [n(v * 0.264172, 2), 'gal/h'];
    }
    return [String(v), ''];
  }
  let stats = {};
  const unitLabel = () => { $('units').textContent = metric ? 'Use °F / mph' : 'Use °C / km/h'; };
  $('units').onclick = () => { metric = !metric; unitLabel(); for (const id in stats) if (stats[id].value != null) paint(stats[id]); dash.build(); labels(); };
  unitLabel();

  function paint(s) {
    const [v, u] = convert(s.pid.kind, s.value);
    s.big.textContent = v; s.unit.textContent = u;
    s.range.textContent = 'low ' + convert(s.pid.kind, s.min)[0] + ' · high ' + convert(s.pid.kind, s.max)[0];
  }
  async function live(run) {
    const active = () => run === liveRun && elm;
    const pids = elm.livePids();
    if (!pids.length) { $('live-note').textContent = 'Your car did not list any live readings.'; return; }
    $('live-note').textContent = pids.length + ' readings from your car';
    for (const pid of pids) {
      if (stats[pid.id]) continue;
      const tile = make('div', 'tile'), row = make('div'), big = make('b', '', '–'), unit = make('i'), range = make('small', '', ' ');
      row.append(big, unit); tile.append(make('span', '', pid.name), row, range); $('tiles').append(tile);
      stats[pid.id] = { pid, big, unit, range, min: Infinity, max: -Infinity, misses: 0 };
    }
    // Fast-changing readings come around every pass, the rest take turns.
    const fast = pids.filter((p) => [0x0C, 0x0D, 0x04, 0x11].includes(p.id)), slow = pids.filter((p) => !fast.includes(p));
    let turn = 0;
    while (active()) {
      const batch = fast.concat(slow.length ? [slow[turn++ % slow.length], slow[turn++ % slow.length]] : []);
      for (const pid of batch) {
        if (!active()) return;
        const s = stats[pid.id];
        try {
          const value = await elm.readPid(pid);
          if (!active()) return;
          s.value = value; s.misses = 0; s.min = Math.min(s.min, value); s.max = Math.max(s.max, value); paint(s);
        } catch (e) {
          if (!active()) return;
          if (lost(e)) { $('live-note').textContent = e.message; return; }
          if (++s.misses >= 3) { s.big.textContent = '–'; s.unit.textContent = ''; } // don't leave a stale number up
          await new Promise((r) => setTimeout(r, 50));
        }
      }
    }
  }

  // ---- adapter check ----
  $('check').onclick = () => task($('check'), 'Checking…', async (current) => {
    const box = $('check-results');
    try {
      const results = await elm.checkAdapter();
      if (!current()) return;
      const flow = results.slice(0, 5).every((r) => r.ok);
      fill(box, make('p', 'message ' + (flow ? 'ok' : 'warn'), flow
        ? 'This adapter says it knows the commands component tests need. Cheap adapters sometimes say OK without doing it, so this is a good sign, not proof.'
        : 'This adapter is missing commands that many component tests need. Codes and live data still work.'));
      for (const r of results) { const i = make('div', 'item'); i.append(make('span', '', r.name), make('span', r.ok ? 'ok' : 'bad', r.ok ? 'Yes' : 'No')); box.append(i); }
      box.append(make('p', '', 'Adapter says it is: ' + elm.version + ' · car connection type ' + hex2(elm.protocol)));
    } catch (e) { if (current()) fill(box, make('p', 'message bad', e.message)); }
  });

  for (const b of $('tabs').children) b.onclick = () => show(b.dataset.page);
})();
