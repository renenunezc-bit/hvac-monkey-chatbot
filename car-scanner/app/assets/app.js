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
    if (next === 'engine') engine(liveRun); else hush();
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
      show('engine');
    } catch (e) {
      if (mine === session) end(e.message);
    }
  }
  function end(message) {
    session++;
    if (elm) elm.close(message);
    elm = null;
    if (native && !demo) native.disconnect();
    demo = false; $('demo').hidden = $('pedals').hidden = true; demoCar = null; soundOff();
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
    else if (type === 'connected') begin({ write: (t) => native.write(t) }, pending);
    else if (type === 'data') { if (elm && !demo) elm.receive(data); }
    else if (type === 'closed') { if (!demo) end(data); }
  };
  // Phone's Back button. true = handled here.
  window.onBack = () => {
    if ($('confirm').open) { $('confirm').close(); return true; }
    if (page !== 'connect' && page !== 'engine') { show('engine'); return true; }
    return false;
  };

  $('search').onclick = () => {
    if (!native) { status('Bluetooth only works in the phone app. Try the pretend car.'); return; }
    seen.clear(); fill($('devices')); native.search();
  };
  $('practice').onclick = () => {
    if (native) native.disconnect();
    demo = true; $('demo').hidden = $('pedals').hidden = false;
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
  function soundOff() {
    if (voice) { voice.stop(); voice = null; }
    if (audio) audio.suspend();
    $('sound').setAttribute('aria-pressed', 'false'); $('sound').textContent = 'Start engine sound';
  }
  function soundOn() {
    if (voice) voice.stop();
    audio = audio || new AudioContext({ latencyHint: 'interactive' });
    audio.resume();
    voice = new window.Sound.EngineSound(audio, choice);
    $('sound').setAttribute('aria-pressed', 'true'); $('sound').textContent = 'Stop engine sound';
  }
  $('sound').onclick = () => (voice ? soundOff() : soundOn());
  const picks = document.querySelectorAll('[data-engine]');
  const markPick = () => picks.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.engine === choice)));
  picks.forEach((b) => { b.onclick = () => { choice = b.dataset.engine; markPick(); if (voice) soundOn(); }; });
  markPick();
  document.addEventListener('visibilitychange', () => { if (document.hidden) soundOff(); });
  for (const b of document.querySelectorAll('[data-gas]')) {
    const press = (rpm) => () => { if (demoCar) demoCar.gas = rpm; };
    b.onpointerdown = press(Number(b.dataset.gas));
    for (const e of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(e, press(0));
    b.oncontextmenu = (e) => e.preventDefault();
  }

  function showRpm(rpm) {
    $('rpm').textContent = rpm == null ? '–' : Math.round(rpm / 10) * 10;
    $('arc').style.strokeDasharray = (rpm == null ? 0 : Math.min(100, rpm / 80)) + ' 200';
  }
  // Boost gauge: the car's own pressure sensor, or the pretend turbo. Always labelled.
  let simulated = null; // null = not chosen: real if the car has the sensor
  const model = new window.Sound.BoostModel();
  $('boost-box').onclick = () => {
    simulated = !useSim(); if (!simulated && !mapPid()) simulated = true;
    model.reset(); showBoost(null);
  };
  const mapPid = () => elm && elm.livePids().find((p) => p.id === 0x0B);
  const useSim = () => (simulated == null ? !mapPid() : simulated || !mapPid());
  function showBoost(psi) { // dial runs from -15 to 25 psi, zero at 37.5%
    const sim = useSim(), at = (v) => (Math.max(-15, Math.min(25, v)) + 15) * 2.5;
    $('boost').textContent = psi == null ? '–' : metric ? (psi * 0.0689476).toFixed(2) : (Math.abs(psi) < 0.05 ? 0 : psi).toFixed(1);
    $('boost-unit').textContent = metric ? 'bar boost' : 'psi boost';
    const from = Math.min(37.5, at(psi || 0)), length = Math.abs(at(psi || 0) - 37.5);
    $('boost-arc').style.strokeDasharray = '0 ' + from + ' ' + length + ' 200';
    $('boost-kind').className = sim ? 'sim' : '';
    $('boost-kind').textContent = sim ? (mapPid() ? 'SIMULATED · tap for real' : 'SIMULATED · car has no boost reading') : 'Real, from your car · tap for simulated';
  }

  async function engine(run) {
    const active = () => run === liveRun && elm;
    showRpm(null); showBoost(null); model.reset(); $('trend').textContent = 'Waiting for the engine…';
    let slow = null, misses = 0, before = performance.now(), gap = 0.12, parked = true, checked = 0;
    const speed = elm.livePids().find((p) => p.id === 0x0D), effort = elm.livePids().find((p) => p.id === 0x04);
    let load = null, turn = 0, air = 101.3;
    const baro = elm.livePids().find((p) => p.id === 0x33); // so boost reads right at altitude
    if (baro) { try { air = await elm.readPid(baro); } catch (e) { if (!active()) return; } }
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
        // RPM is read every pass; pressure and engine load take turns.
        const sim = useSim(), map = sim ? null : mapPid(), wantLoad = effort && (sim || (voice && voice.engine.solo));
        turn++;
        if (map && (!wantLoad || turn % 2)) {
          let psi = null;
          try { psi = ((await elm.readPid(map)) - air) * 0.145038; } catch (e) { if (lost(e)) throw e; }
          if (!active()) return;
          if (!useSim()) showBoost(psi);
        }
        if (wantLoad && turn % 2 === 0) {
          try { load = await elm.readPid(effort); } catch (e) { if (lost(e)) throw e; load = null; }
          if (!active()) return;
        }
        if (useSim()) { model.step(rpm, now / 1000, effort ? load : null); showBoost(rpm < 300 ? 0 : model.boost * 15); }
        if (!voice) continue;
        const range = voice.engine.twoStep;
        if (range && speed && rpm >= range[0] && rpm <= range[1] && now - checked > 1000) {
          checked = now;
          try { parked = (await elm.readPid(speed)) < 3; } catch (e) { if (lost(e)) throw e; parked = false; }
          if (!active()) return;
        }
        if (voice) voice.set(rpm, Math.max(0.05, gap * 0.8), undefined, parked, load);
      } catch (e) {
        if (!active()) return;
        if (++misses >= 3 || lost(e)) { showRpm(null); showBoost(null); hush(); slow = null; $('trend').textContent = lost(e) ? e.message : 'No RPM from the car. Is the engine on?'; }
        if (lost(e)) return;
        await new Promise((r) => setTimeout(r, misses >= 3 ? 500 : 50));
      }
    }
  }

  // ---- live data ----
  function convert(kind, v) {
    const n = (x, d = 0) => (Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toFixed(d);
    switch (kind) {
      case 'rpm': return [n(v), 'rpm'];
      case 'percent': return [n(v), '%'];
      case 'volts': return [n(v, 2), 'V'];
      case 'degrees': return [n(v, 1), '°'];
      case 'flow': return [n(v, 1), 'g/s'];
      case 'seconds': return [Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0'), 'min'];
      case 'temp': return metric ? [n(v), '°C'] : [n(v * 9 / 5 + 32), '°F'];
      case 'speed': return metric ? [n(v), 'km/h'] : [n(v * 0.621371), 'mph'];
      case 'distance': return metric ? [n(v), 'km'] : [n(v * 0.621371), 'mi'];
      case 'pressure': return metric ? [n(v), 'kPa'] : [n(v * 0.145038, 1), 'psi'];
      case 'fuelrate': return metric ? [n(v, 1), 'L/h'] : [n(v * 0.264172, 2), 'gal/h'];
    }
    return [String(v), ''];
  }
  let stats = {};
  const unitLabel = () => { $('units').textContent = metric ? 'Use °F / mph' : 'Use °C / km/h'; };
  $('units').onclick = () => { metric = !metric; unitLabel(); for (const id in stats) paint(stats[id]); };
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
