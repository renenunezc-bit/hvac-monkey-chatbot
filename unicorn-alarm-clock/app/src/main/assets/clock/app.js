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
  character: "idols", // "idols" | "unicorn" | "custom"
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

const CHEERS = {
  unicorn: ["You're amazing!", "Sparkle on!", "Hi, {name}!", "Unicorn hug!", "You shine!", "Best day ever!", "Dance time!"],
  idols: ["Hi, {name}!", "Squad up!", "You're our fourth member!", "Stage time!", "Shine bright!", "No monster can stop us!", "Dance break!"],
  custom: ["Hi, {name}!", "You're amazing!", "You shine!", "Best day ever!", "Dance time!"],
};
const WAKE_TITLES = {
  unicorn: ["Rise and shine, {name}!", "Good morning, {name}!", "Showtime, {name}!", "Wake up, superstar!"],
  idols: ["Showtime, {name}!", "The Star Hunters need you, {name}!", "Rise and shine, {name}!", "Encore! Time to wake up!"],
  custom: ["Rise and shine, {name}!", "Good morning, {name}!", "Showtime, {name}!", "Wake up, superstar!"],
};
let customPicture = "";
function loadPicture() { try { customPicture = native.getPicture() || ""; } catch (e) { customPicture = ""; } }
function charKey() { return CHEERS[settings.character] ? settings.character : "unicorn"; }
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
    case "sleep": return settings.character === "unicorn" ? "Stay in bed, sleepy unicorn" : "Stay in bed, it's still sleepy time";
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
  document.getElementById("unicorn").innerHTML = heroHTML(settings.character, mode === "sleep" ? "sleep" : "awake", customPicture);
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
  document.getElementById("ringUnicorn").innerHTML = heroHTML(settings.character, "sing", customPicture);
  document.getElementById("ringTitle").textContent = pick(WAKE_TITLES[charKey()]);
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
  b.textContent = mode === "sleep" ? "Shhh… sleepy time" : pick(CHEERS[charKey()]);
  b.classList.remove("hidden");
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => b.classList.add("hidden"), 2200);
});

// ---------------------------------------------------------------------------
// Parent gate: hold the gear for 2 seconds, then answer a multiplication question
// ---------------------------------------------------------------------------
let holdTimer = null, gateAnswer = 0;
const gear = document.getElementById("gear");
gear.addEventListener("contextmenu", (e) => e.preventDefault());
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
  document.getElementById("sChar").value = s.character;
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
  s.character = document.getElementById("sChar").value;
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
document.getElementById("btnPickPic").addEventListener("click", () => native.pickPicture());
document.getElementById("btnPick").addEventListener("click", () => native.pickSound());
document.getElementById("btnPreview").addEventListener("click", () => { applySettings(readForm()); native.previewSound(); });
document.getElementById("btnTest").addEventListener("click", () => { applySettings(readForm()); closeModals(); native.testAlarm(); });
document.getElementById("btnAndroid").addEventListener("click", () => native.openAndroidSettings());
document.getElementById("sNight").addEventListener("input", (e) => native.setBrightness(e.target.value / 100));
document.getElementById("sDay").addEventListener("input", (e) => native.setBrightness(e.target.value / 100));

// Native calls this after the picture picker returns.
window.onPicturePicked = function () {
  loadPicture();
  document.getElementById("sChar").value = "custom";
  applySettings(readForm());
};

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
  // Browser version (phone/computer preview). The alarm only rings while this page is open.
  let ringing = false, snoozeUntil = 0, ctx = null, beepTimer = null, song = null, songUrl = null, firedAt = 0;
  const store = {
    get() { try { return localStorage.getItem("unicornSettings"); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem("unicornSettings", v); } catch (e) { /* not saved */ } },
  };
  function audioCtx() {
    try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); } catch (e) { ctx = null; }
    return ctx;
  }
  // Unlock audio + keep the screen awake after the first tap (browsers require a tap first).
  document.addEventListener("pointerdown", () => {
    audioCtx();
    try { navigator.wakeLock && navigator.wakeLock.request("screen").catch(() => {}); } catch (e) { /* optional */ }
  }, { passive: true });
  function beep() {
    const c = audioCtx(); if (!c) return;
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = f; o.connect(g); g.connect(c.destination);
      const t = c.currentTime + i * 0.2;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      o.start(t); o.stop(t + 0.7);
    });
  }
  function startSound(loop) {
    stopSound();
    if (settings.sound === "custom" && songUrl) {
      song = new Audio(songUrl); song.loop = loop; song.volume = settings.volume / 100;
      song.play().catch(() => {});
      if (!loop) setTimeout(stopSound, 12000);
    } else {
      beep();
      if (loop) beepTimer = setInterval(beep, 1700);
    }
  }
  function stopSound() {
    clearInterval(beepTimer); beepTimer = null;
    if (song) { song.pause(); song = null; }
  }
  function nextRegular(after) {
    let s; try { s = JSON.parse(store.get()); } catch (e) { s = null; }
    if (!s || !Array.isArray(s.days)) return 0;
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
  function nextAlarm() {
    const now = Date.now();
    const cands = [nextRegular(now), snoozeUntil > now ? snoozeUntil : 0].filter(Boolean);
    return cands.length ? Math.min(...cands) : 0;
  }
  function ring() { ringing = true; startSound(true); window.onAlarmRing(); }
  // Check every few seconds whether it's alarm time.
  let armed = nextAlarm();
  setInterval(() => {
    const now = Date.now();
    if (armed && now >= armed && now - armed < 120000 && firedAt !== armed && !ringing) { firedAt = armed; snoozeUntil = 0; ring(); }
    armed = nextAlarm();
  }, 3000);

  const picker = document.createElement("input");
  picker.type = "file"; picker.accept = "audio/*"; picker.hidden = true;
  document.body.appendChild(picker);
  picker.addEventListener("change", () => {
    const f = picker.files && picker.files[0];
    if (!f) return;
    if (songUrl) URL.revokeObjectURL(songUrl);
    songUrl = URL.createObjectURL(f);
    window.onSoundPicked(f.name);
  });

  const picPicker = document.createElement("input");
  picPicker.type = "file"; picPicker.accept = "image/*"; picPicker.hidden = true;
  document.body.appendChild(picPicker);
  let picture = "";
  try { picture = localStorage.getItem("unicornPicture") || ""; } catch (e) { picture = ""; }
  picPicker.addEventListener("change", () => {
    const f = picPicker.files && picPicker.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      picture = c.toDataURL("image/jpeg", 0.85);
      try { localStorage.setItem("unicornPicture", picture); } catch (e) { /* kept for this visit only */ }
      URL.revokeObjectURL(img.src);
      window.onPicturePicked();
    };
    img.src = URL.createObjectURL(f);
  });

  return {
    getPicture: () => picture,
    pickPicture: () => picPicker.click(),
    getSettings: () => store.get(),
    saveSettings: (json) => { store.set(json); armed = 0; },
    getNextAlarm: () => String(nextAlarm()),
    isRinging: () => ringing,
    stopAlarm: () => { ringing = false; snoozeUntil = 0; stopSound(); },
    snooze: () => { ringing = false; stopSound(); snoozeUntil = Date.now() + settings.snoozeMin * 60000; },
    setBrightness: () => {},
    pickSound: () => picker.click(),
    previewSound: () => startSound(false),
    stopPreview: () => { if (!ringing) stopSound(); },
    testAlarm: () => ring(),
    openAndroidSettings: () => toast("This button opens Android settings on the Echo Show."),
  };
}

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------
loadPicture();
makeStars();
tick();
setInterval(tick, 1000);

// Screen-burn protection for phones with OLED screens (e.g. Pixel): drift the clock a few pixels every minute.
setInterval(() => {
  const dx = Math.round(Math.random() * 16 - 8), dy = Math.round(Math.random() * 10 - 5);
  document.getElementById("clockface").style.transform = `translate(${dx}px, ${dy}px)`;
  document.getElementById("squishies").style.transform = `translate(${-dx}px, 0)`;
}, 60000);
if (native.isRinging()) window.onAlarmRing();

// Preview helpers: ?mode=sleep|morning|winddown|day&ring=1
(function previewParams() {
  const p = new URLSearchParams(location.search);
  if (window.Android) return;
  setTimeout(() => toast("Tap the screen once to turn on sound. Keep this page open for the alarm."), 800);
  if (p.get("mode")) { const m = p.get("mode"); computeMode = () => m; mode = ""; tick(); }
  if (p.get("ring")) window.onAlarmRing();
  if (p.get("settings")) openSettings();
})();
