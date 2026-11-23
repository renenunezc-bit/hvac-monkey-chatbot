"use strict";

// ---------------------------------------------------------------------------
// Native bridge. On the Echo Show the Android app injects window.Android.
// In a desktop browser we fall back to a mock so the page can be previewed.
// ---------------------------------------------------------------------------
const native = window.Android || makeBrowserMock();

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const DEFAULTS = {
  name: "Superstar",
  use24h: false,
  days: DAY_NAMES.map((_, i) => {
    const school = i >= 1 && i <= 5;
    return { alarm: school, wake: school ? "07:00" : "08:00", bed: school ? "20:00" : "20:30" };
  }),
  snoozeMin: 5,
  windDownMin: 30,
  volume: 80,
  rampSec: 30,
  sound: "chime",
  soundName: "",
  nightBrightness: 4,
  dayBrightness: 70,
};

const CHEERS = ["You're amazing!", "Sparkle on!", "Hi, {name}!", "Unicorn hug!", "You shine!", "Best day ever!", "Dance time!"];
const WAKE_TITLES = ["Rise and shine, {name}!", "Good morning, {name}!", "Showtime, {name}!", "Wake up, superstar!"];
const PARTY_TEXT = ["You're a superstar!", "Great job, {name}!", "Best wake-up ever!"];

let settings = loadSettings();
let mode = "";
let lastBrightness = null;

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
function loadSettings() {
  let s = null;
  try { s = JSON.parse(native.getSettings() || "null"); } catch (e) { s = null; }
  const merged = Object.assign({}, DEFAULTS, s || {});
  if (!Array.isArray(merged.days) || merged.days.length !== 7) merged.days = DEFAULTS.days;
  if (!s) native.saveSettings(JSON.stringify(merged)); // first run: give native side the defaults
  return merged;
}

function personalize(text) { return text.replace("{name}", settings.name || "Superstar"); }
function pick(list) { return personalize(list[Math.floor(Math.random() * list.length)]); }
function toMin(hhmm) { const [h, m] = String(hhmm).split(":").map(Number); return (h || 0) * 60 + (m || 0); }

function formatHM(h, m) {
  if (settings.use24h) return { hm: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`, ampm: "" };
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return { hm: `${h12}:${String(m).padStart(2, "0")}`, ampm: h < 12 ? "AM" : "PM" };
}
function formatClock(hhmm) { const t = toMin(hhmm); const f = formatHM(Math.floor(t / 60), t % 60); return `${f.hm}${f.ampm ? " " + f.ampm : ""}`; }

// ---------------------------------------------------------------------------
// Mode: sleep (stay in bed) / morning (ok to get up) / day / winddown
// ---------------------------------------------------------------------------
function computeMode(now) {
  const today = settings.days[now.getDay()];
  const mins = now.getHours() * 60 + now.getMinutes();
  const wake = toMin(today.wake);
  const bed = toMin(today.bed);
  if (mins < wake || mins >= bed) return "sleep";
  if (mins < wake + 60) return "morning";
  if (settings.windDownMin > 0 && mins >= bed - settings.windDownMin) return "winddown";
  return "day";
}

function statusText(m, now) {
  const today = settings.days[now.getDay()];
  switch (m) {
    case "sleep": return "Stay in bed, sleepy unicorn";
    case "morning": return "Light is green! You can get up!";
    case "winddown": {
      const left = toMin(today.bed) - (now.getHours() * 60 + now.getMinutes());
      return `Bedtime in ${left} min — pajamas on!`;
    }
    default: return "Have a sparkly day!";
  }
}

function setMode(m) {
  if (m === mode) return;
  mode = m;
  document.body.className = "mode-" + m;
  drawUnicorn();
  drawSquishies();
  const b = m === "sleep" ? settings.nightBrightness : m === "winddown" ? Math.max(settings.nightBrightness, Math.round(settings.dayBrightness / 2)) : settings.dayBrightness;
  if (b !== lastBrightness) { lastBrightness = b; native.setBrightness(b / 100); }
}

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------
function drawUnicorn() {
  document.getElementById("unicorn").innerHTML = unicornSVG(mode === "sleep" ? "sleep" : "awake");
}

function drawSquishies() {
  const box = document.getElementById("squishies");
  box.innerHTML = "";
  SQUISHY_KINDS.forEach((s, i) => {
    const el = document.createElement("div");
    el.className = "squishy";
    el.style.animationDelay = `${-i * 0.5}s`;
    el.innerHTML = squishySVG(s, mode === "sleep");
    el.addEventListener("pointerdown", (ev) => {
      el.classList.remove("squish"); void el.offsetWidth; el.classList.add("squish");
      sparkles(ev.clientX, ev.clientY, 7);
    });
    box.appendChild(el);
  });
}

function makeStars() {
  const sky = document.getElementById("sky");
  for (let i = 0; i < 45; i++) {
    const s = document.createElement("div");
    s.className = "star";
    s.style.left = Math.random() * 100 + "%";
    s.style.top = Math.random() * 70 + "%";
    s.style.animationDelay = -Math.random() * 3 + "s";
    sky.appendChild(s);
  }
}

function sparkles(x, y, n) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement("div");
    s.className = "sparkle";
    s.textContent = "✦";
    s.style.left = x + "px"; s.style.top = y + "px";
    const a = Math.random() * Math.PI * 2, d = 40 + Math.random() * 70;
    s.style.setProperty("--dx", Math.cos(a) * d + "px");
    s.style.setProperty("--dy", Math.sin(a) * d + "px");
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 900);
  }
}

function confetti(n) {
  const colors = ["#ff5fa2", "#fff59d", "#8fd3ff", "#c79bff", "#7dffc4", "#fff"];
  for (let i = 0; i < n; i++) {
    const c = document.createElement("div");
    c.className = "confetti";
    c.style.left = Math.random() * 100 + "vw";
    c.style.background = colors[i % colors.length];
    c.style.animationDelay = Math.random() * 0.8 + "s";
    c.style.borderRadius = i % 3 === 0 ? "50%" : "2px";
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 4000);
  }
}

// ---------------------------------------------------------------------------
// Clock tick
// ---------------------------------------------------------------------------
function tick() {
  const now = new Date();
  const f = formatHM(now.getHours(), now.getMinutes());
  document.getElementById("hm").textContent = f.hm;
  document.getElementById("ampm").textContent = f.ampm;
  document.getElementById("date").textContent = `${DAY_NAMES[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;
  setMode(computeMode(now));
  document.getElementById("greeting").textContent =
    mode === "sleep" ? `Sweet dreams, ${settings.name}` : mode === "morning" ? `Good morning, ${settings.name}!` : `Hi, ${settings.name}!`;
  document.getElementById("status").textContent = statusText(mode, now);

  const next = Number(native.getNextAlarm() || 0);
  const nextEl = document.getElementById("next");
  if (next > 0) {
    const d = new Date(next);
    const nf = formatHM(d.getHours(), d.getMinutes());
    const sameDay = d.toDateString() === now.toDateString();
    const tomorrow = new Date(now.getTime() + 86400000).toDateString() === d.toDateString();
    const when = sameDay ? "today" : tomorrow ? "tomorrow" : DAY_NAMES[d.getDay()];
    nextEl.textContent = `Alarm: ${nf.hm}${nf.ampm ? " " + nf.ampm : ""} ${when}`;
  } else {
    nextEl.textContent = "No alarm set";
  }
}

// ---------------------------------------------------------------------------
// Alarm ringing (called by native, or on load if already ringing)
// ---------------------------------------------------------------------------
window.onAlarmRing = function () {
  closeModals();
  document.getElementById("ringUnicorn").innerHTML = unicornSVG("sing");
  document.getElementById("ringTitle").textContent = pick(WAKE_TITLES);
  const snooze = document.getElementById("btnSnooze");
  snooze.classList.toggle("hidden", !settings.snoozeMin);
  snooze.textContent = `${settings.snoozeMin} more min`;
  document.getElementById("ring").classList.remove("hidden");
};

window.onAlarmStopped = function () {
  document.getElementById("ring").classList.add("hidden");
};

document.getElementById("btnUp").addEventListener("click", () => {
  native.stopAlarm();
  document.getElementById("ring").classList.add("hidden");
  const party = document.getElementById("party");
  document.getElementById("partyText").textContent = pick(PARTY_TEXT);
  party.classList.remove("hidden");
  confetti(80);
  setTimeout(() => party.classList.add("hidden"), 4500);
  tick();
});

document.getElementById("btnSnooze").addEventListener("click", () => {
  native.snooze();
  document.getElementById("ring").classList.add("hidden");
  tick();
});

// ---------------------------------------------------------------------------
// Unicorn taps
// ---------------------------------------------------------------------------
let bubbleTimer = null;
document.getElementById("unicorn").addEventListener("pointerdown", (ev) => {
  const u = document.getElementById("unicorn");
  u.classList.remove("jump"); void u.offsetWidth; u.classList.add("jump");
  sparkles(ev.clientX, ev.clientY, 10);
  const b = document.getElementById("bubble");
  b.textContent = mode === "sleep" ? "Shhh… sleepy time" : pick(CHEERS);
  b.classList.remove("hidden");
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => b.classList.add("hidden"), 2200);
});

// ---------------------------------------------------------------------------
// Parent gate: hold the gear for 2 seconds, then answer a multiplication question
// ---------------------------------------------------------------------------
let holdTimer = null, gateAnswer = 0;
const gear = document.getElementById("gear");
gear.addEventListener("pointerdown", () => {
  gear.classList.add("holding");
  holdTimer = setTimeout(() => { gear.classList.remove("holding"); openGate(); }, 2000);
});
["pointerup", "pointerleave", "pointercancel"].forEach((e) =>
  gear.addEventListener(e, () => { clearTimeout(holdTimer); gear.classList.remove("holding"); }));

function openGate() {
  const a = 6 + Math.floor(Math.random() * 7), b = 6 + Math.floor(Math.random() * 7);
  gateAnswer = a * b;
  document.getElementById("gateQ").textContent = `What is ${a} × ${b}?`;
  const input = document.getElementById("gateA");
  input.value = "";
  document.getElementById("gate").classList.remove("hidden");
  setTimeout(() => input.focus(), 50);
}
document.getElementById("gateOk").addEventListener("click", () => {
  if (Number(document.getElementById("gateA").value) === gateAnswer) {
    document.getElementById("gate").classList.add("hidden");
    openSettings();
  } else {
    document.getElementById("gateQ").textContent = "Not quite — ask a grown-up!";
  }
});
document.getElementById("gateCancel").addEventListener("click", closeModals);

function closeModals() {
  native.stopPreview();
  document.getElementById("gate").classList.add("hidden");
  document.getElementById("settings").classList.add("hidden");
}

// ---------------------------------------------------------------------------
// Settings form
// ---------------------------------------------------------------------------
function openSettings() {
  const s = settings;
  document.getElementById("sName").value = s.name;
  const tbody = document.querySelector("#sDays tbody");
  tbody.innerHTML = "";
  s.days.forEach((d, i) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${DAY_NAMES[i]}</td>
      <td><input type="checkbox" data-k="alarm" ${d.alarm ? "checked" : ""}></td>
      <td><input type="time" data-k="wake" value="${d.wake}"></td>
      <td><input type="time" data-k="bed" value="${d.bed}"></td>`;
    tbody.appendChild(tr);
  });
  document.getElementById("sSnooze").value = String(s.snoozeMin);
  document.getElementById("sWind").value = String(s.windDownMin);
  document.getElementById("s24").value = s.use24h ? "1" : "0";
  document.getElementById("sVol").value = s.volume;
  document.getElementById("sRamp").value = s.rampSec;
  document.getElementById("sNight").value = s.nightBrightness;
  document.getElementById("sDay").value = s.dayBrightness;
  document.getElementById("sSound").value = s.sound;
  showSoundName(s.soundName);
  document.getElementById("settings").classList.remove("hidden");
}

function showSoundName(name) {
  document.getElementById("sSoundName").textContent = name ? `Your song: ${name}` : "No song chosen yet (uses the built-in chime).";
}

function readForm() {
  const s = Object.assign({}, settings);
  s.name = document.getElementById("sName").value.trim() || "Superstar";
  s.days = [...document.querySelectorAll("#sDays tbody tr")].map((tr) => ({
    alarm: tr.querySelector('[data-k="alarm"]').checked,
    wake: tr.querySelector('[data-k="wake"]').value || "07:00",
    bed: tr.querySelector('[data-k="bed"]').value || "20:00",
  }));
  s.snoozeMin = Number(document.getElementById("sSnooze").value);
  s.windDownMin = Number(document.getElementById("sWind").value);
  s.use24h = document.getElementById("s24").value === "1";
  s.volume = Number(document.getElementById("sVol").value);
  s.rampSec = Number(document.getElementById("sRamp").value);
  s.nightBrightness = Number(document.getElementById("sNight").value);
  s.dayBrightness = Number(document.getElementById("sDay").value);
  s.sound = document.getElementById("sSound").value;
  return s;
}

function applySettings(s) {
  settings = s;
  native.saveSettings(JSON.stringify(s));
  mode = ""; lastBrightness = null;
  tick();
}

document.getElementById("btnSave").addEventListener("click", () => { applySettings(readForm()); closeModals(); });
document.getElementById("btnClose").addEventListener("click", closeModals);
document.getElementById("btnPick").addEventListener("click", () => native.pickSound());
document.getElementById("btnPreview").addEventListener("click", () => { applySettings(readForm()); native.previewSound(); });
document.getElementById("btnTest").addEventListener("click", () => { applySettings(readForm()); closeModals(); native.testAlarm(); });
document.getElementById("btnAndroid").addEventListener("click", () => native.openAndroidSettings());
document.getElementById("sNight").addEventListener("input", (e) => native.setBrightness(e.target.value / 100));
document.getElementById("sDay").addEventListener("input", (e) => native.setBrightness(e.target.value / 100));

// Native calls this after the song picker returns.
window.onSoundPicked = function (name) {
  settings.soundName = name;
  document.getElementById("sSound").value = "custom";
  showSoundName(name);
  applySettings(readForm());
};

// ---------------------------------------------------------------------------
// Browser preview mock (not used on the device)
// ---------------------------------------------------------------------------
function makeBrowserMock() {
  let ringing = false, snoozeUntil = 0, ctx = null, beepTimer = null;
  const store = {
    get() { try { return localStorage.getItem("unicornSettings"); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem("unicornSettings", v); } catch (e) { /* preview only */ } },
  };
  function beep() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      [523, 659, 784, 1047].forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.connect(g); g.connect(ctx.destination);
        const t = ctx.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
        o.start(t); o.stop(t + 0.5);
      });
    } catch (e) { /* no audio */ }
  }
  function stopBeep() { clearInterval(beepTimer); beepTimer = null; }
  function nextRegular(after) {
    let s; try { s = JSON.parse(store.get()); } catch (e) { s = null; }
    if (!s) return 0;
    for (let off = 0; off <= 7; off++) {
      const d = new Date(after); d.setDate(d.getDate() + off);
      const day = s.days[d.getDay()];
      if (!day.alarm) continue;
      const [h, m] = day.wake.split(":").map(Number);
      d.setHours(h, m, 0, 0);
      if (d.getTime() > after) return d.getTime();
    }
    return 0;
  }
  return {
    getSettings: () => store.get(),
    saveSettings: (json) => store.set(json),
    getNextAlarm: () => {
      const now = Date.now();
      const r = nextRegular(now);
      const cands = [r, snoozeUntil > now ? snoozeUntil : 0].filter(Boolean);
      return String(cands.length ? Math.min(...cands) : 0);
    },
    isRinging: () => ringing,
    stopAlarm: () => { ringing = false; snoozeUntil = 0; stopBeep(); },
    snooze: () => { ringing = false; stopBeep(); snoozeUntil = Date.now() + settings.snoozeMin * 60000; },
    setBrightness: () => {},
    pickSound: () => alert("On the Echo Show this opens the file picker so you can choose a song."),
    previewSound: () => beep(),
    stopPreview: () => {},
    testAlarm: () => { ringing = true; beep(); beepTimer = setInterval(beep, 1500); window.onAlarmRing(); },
    openAndroidSettings: () => alert("On the Echo Show this opens Android settings."),
  };
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
makeStars();
tick();
setInterval(tick, 1000);
if (native.isRinging()) window.onAlarmRing();

// Preview helpers: ?mode=sleep|morning|winddown|day&ring=1
(function previewParams() {
  const p = new URLSearchParams(location.search);
  if (window.Android) return;
  if (p.get("mode")) { const m = p.get("mode"); computeMode = () => m; mode = ""; tick(); }
  if (p.get("ring")) window.onAlarmRing();
  if (p.get("settings")) openSettings();
})();
