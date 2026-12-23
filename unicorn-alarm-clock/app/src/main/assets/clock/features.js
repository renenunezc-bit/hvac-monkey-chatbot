"use strict";
// Version 2 extras: star rewards + sticker book, bedtime & morning routines, Sleepy Time
// (sleep sounds + night light), Freeze Dance party, two mini games, countdowns,
// talking clock, wake-up challenge and squishy jokes.

// ---------------------------------------------------------------------------
// Extra settings (merged into the saved settings)
// ---------------------------------------------------------------------------
Object.assign(DEFAULTS, {
  bedRoutine: "🛁 Bath time\n🪥 Brush teeth\n👚 Pajamas on\n🚽 Potty\n📖 Story time",
  morningRoutine: "🚽 Potty\n🪥 Brush teeth\n👕 Get dressed\n🥣 Eat breakfast\n🎒 Grab backpack",
  events: "🎄 Christmas | 12-25\n🎆 New Year | 01-01",
  birthday: "",
  gameMinutes: 15,
  wakeChallenge: false,
  talking: true,
});
Object.keys(DEFAULTS).forEach((k) => { if (settings[k] === undefined) settings[k] = DEFAULTS[k]; });

// ---------------------------------------------------------------------------
// Saved progress (stars, stickers, streaks, routines, game time)
// ---------------------------------------------------------------------------
const hasNativeState = !!(window.Android && window.Android.getState);
const Store = {
  get() {
    try { return JSON.parse((hasNativeState ? Android.getState() : localStorage.getItem("unicornState")) || "{}") || {}; }
    catch (e) { return {}; }
  },
  save(s) {
    const j = JSON.stringify(s);
    try { if (hasNativeState) Android.saveState(j); else localStorage.setItem("unicornState", j); } catch (e) { /* not saved */ }
  },
};
const state = Object.assign({
  stars: 0, total: 0, streak: 0, lastWake: "", seen: 0,
  bestCatch: 0, bestBop: 0, routines: {}, gameDay: "", gameSec: 0, danceDay: "",
}, Store.get());
function saveState() { Store.save(state); }

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function $(id) { return document.getElementById(id); }
function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

// ---------------------------------------------------------------------------
// Talking clock
// ---------------------------------------------------------------------------
function speak(text) {
  if (!settings.talking) return;
  try {
    if (window.Android && Android.speak) { Android.speak(text); return; }
    if (window.speechSynthesis) {
      const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 1.15;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    }
  } catch (e) { /* no voice available */ }
}
function spokenTime(d = new Date()) {
  const h = d.getHours(), m = d.getMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = m === 0 ? "o'clock" : m < 10 ? `oh ${m}` : String(m);
  const part = h < 12 ? "in the morning" : h < 17 ? "in the afternoon" : "at night";
  return `It's ${h12} ${mm} ${part}.`;
}
function ordinal(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

// ---------------------------------------------------------------------------
// Stars + stickers
// ---------------------------------------------------------------------------
function stickersUnlocked() { return STICKERS.filter((s) => state.total >= s.at).length; }

function addStars(n, reason) {
  if (n <= 0) return;
  state.stars += n; state.total += n;
  saveState();
  updateStarCount(true);
  flyStars(n, reason);
  const unlocked = stickersUnlocked();
  if (unlocked > state.seen) {
    const s = STICKERS[unlocked - 1];
    state.seen = unlocked; saveState();
    setTimeout(() => showStickerUnlock(s), 1600);
  }
}

function updateStarCount(bump) {
  const b = $("starCount"); if (!b) return;
  b.querySelector("span").textContent = state.stars;
  if (bump) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
}

function flyStars(n, reason) {
  Sound.sfx.coin();
  const t = el("div", "star-toast", `<b>+${n}</b> ${star5svg()} ${reason ? `<small>${esc(reason)}</small>` : ""}`);
  t.style.top = (14 + (document.querySelectorAll(".star-toast").length % 3) * 11) + "vh";
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}
function star5svg(size) {
  return `<svg class="mini-star" viewBox="0 0 100 100" ${size ? `style="width:${size};height:${size}"` : ""}>${star5(50, 52, 46, "#ffd36e", "#f2b84b")}</svg>`;
}

function showStickerUnlock(s) {
  const o = el("div", "overlay sticker-unlock",
    `<div class="unlock-card"><div class="unlock-art">${s.draw()}</div>
     <h2>New sticker!</h2><p>${esc(s.name)}</p><button class="big-btn">Yay!</button></div>`);
  document.body.appendChild(o);
  Sound.sfx.fanfare(); confetti(70);
  speak(`You got a new sticker! ${s.name}!`);
  const close = () => o.remove();
  o.querySelector("button").addEventListener("click", close);
  setTimeout(close, 9000);
}

// ---------------------------------------------------------------------------
// Countdowns (holidays, birthday)
// ---------------------------------------------------------------------------
function parseEvents() {
  const list = [];
  String(settings.events || "").split("\n").forEach((line) => {
    const [label, date] = line.split("|").map((x) => (x || "").trim());
    if (!label || !date) return;
    const m = date.match(/^(?:(\d{4})-)?(\d{1,2})-(\d{1,2})$/);
    if (m) list.push({ label, year: m[1] ? +m[1] : null, month: +m[2], day: +m[3] });
  });
  if (settings.birthday) {
    const m = settings.birthday.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) list.push({ label: `🎂 ${settings.name}'s birthday`, year: null, month: +m[2], day: +m[3], birthday: true });
  }
  return list;
}
function nextEvent(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let best = null;
  parseEvents().forEach((e) => {
    let d = new Date(e.year || today.getFullYear(), e.month - 1, e.day);
    if (!e.year && d < today) d = new Date(today.getFullYear() + 1, e.month - 1, e.day);
    if (d < today) return;
    const days = Math.round((d - today) / 86400000);
    if (!best || days < best.days) best = Object.assign({}, e, { days });
  });
  return best;
}
function countdownText(ev) {
  if (!ev) return "";
  const name = ev.label.replace(/^\S+\s/, ""), icon = ev.label.split(" ")[0];
  if (ev.days === 0) return ev.birthday ? `${icon} Happy birthday, ${settings.name}!` : `${icon} It's ${name}!`;
  if (ev.days === 1) return `${icon} 1 more sleep until ${name}!`;
  if (ev.days > 120) return "";
  return `${icon} ${ev.days} sleeps until ${name}!`;
}

// ---------------------------------------------------------------------------
// Home screen additions: star counter, countdown, dock
// ---------------------------------------------------------------------------
const homeExtras = el("div", "", `
  <button id="starCount" aria-label="Sticker book">${star5svg()}<span>0</span></button>
  <nav id="dock">
    <button data-go="bed" class="dock-btn" aria-label="Bedtime">${ICONS.moon}<small>Bedtime</small></button>
    <button data-go="morning" class="dock-btn" aria-label="Morning">${ICONS.sun}<small>Morning</small></button>
    <button data-go="games" class="dock-btn" aria-label="Games">${ICONS.game}<small>Games</small></button>
    <button data-go="dance" class="dock-btn" aria-label="Dance party">${ICONS.music}<small>Dance</small></button>
    <button data-go="stickers" class="dock-btn" aria-label="Stickers">${ICONS.book}<small>Stickers</small></button>
  </nav>`);
while (homeExtras.firstChild) document.body.appendChild(homeExtras.firstChild);
$("right").appendChild(el("div", "", "")).id = "countdown";
updateStarCount(false);

const quiet = () => mode === "sleep" || mode === "winddown";
$("starCount").addEventListener("click", () => openStickers());
$("dock").addEventListener("click", (e) => {
  const b = e.target.closest("[data-go]"); if (!b) return;
  Sound.sfx.pop();
  const go = b.dataset.go;
  if ((go === "games" || go === "dance") && quiet()) { homeBubble("Shh… games are sleeping. Try Bedtime!"); return; }
  if (go === "bed") mode === "sleep" ? openSleepy() : openRoutine("bed");
  else if (go === "morning") openRoutine("morning");
  else if (go === "games") openGames();
  else if (go === "dance") openDance();
  else if (go === "stickers") openStickers();
});

function homeBubble(text) {
  const b = $("bubble");
  b.textContent = text; b.classList.remove("hidden");
  clearTimeout(homeBubble.t); homeBubble.t = setTimeout(() => b.classList.add("hidden"), 2800);
}

// Talking clock: tap the time
$("time").addEventListener("click", () => { Sound.sfx.pop(); speak(spokenTime()); });

// Squishy jokes
const JOKES = [
  "What do you call a sleepy dinosaur? A dino-snore!",
  "Why did the cookie go to the doctor? It felt crummy!",
  "What does a cloud wear? Thunderwear!",
  "Why are fish so smart? They live in schools!",
  "What do you call a bear with no teeth? A gummy bear!",
  "Why did the banana go out? It wasn't peeling well!",
  "What's a cat's favorite color? Purr-ple!",
  "Why can't you trust a pencil? It's pointless!",
  "What sound does a sleepy squishy make? Squish-snore!",
  "What do stars eat? Space-ghetti!",
  "Why did the music note sit down? It needed a rest!",
  "What do you call a unicorn with no horn? A horse!",
];
$("squishies").addEventListener("pointerdown", (e) => {
  if (quiet() || Math.random() > 0.45) return;
  const j = JOKES[Math.floor(Math.random() * JOKES.length)];
  const b = el("div", "joke", esc(j));
  b.style.left = Math.min(window.innerWidth - 260, Math.max(10, e.clientX - 120)) + "px";
  document.body.appendChild(b);
  setTimeout(() => b.remove(), 4500);
});

let birthdayCelebrated = "";
function featuresTick() {
  const now = new Date();
  const ev = nextEvent(now);
  $("countdown").textContent = countdownText(ev);
  if (ev && ev.days === 0 && ev.birthday) {
    $("greeting").textContent = `Happy birthday, ${settings.name}!`;
    if (birthdayCelebrated !== dayKey(now) && !quiet()) { birthdayCelebrated = dayKey(now); confetti(90); Sound.sfx.fanfare(); }
  }
  const dock = $("dock");
  dock.classList.toggle("quiet", quiet());
  dock.querySelector('[data-go="games"]').classList.toggle("hidden", !Number(settings.gameMinutes));
  // Night light closes itself when the morning light turns green; games close at bedtime.
  if (current === "scr-sleepy" && mode === "morning") closeScreens();
  if ((current === "scr-dance" || current === "scr-games" || current === "scr-catch" || current === "scr-bop") && quiet()) closeScreens();
  if (current && IDLE_SCREENS.includes(current) && Date.now() - lastTouch > 120000) closeScreens();
}
setInterval(featuresTick, 1000);

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------
let current = null, lastTouch = Date.now(), cleanup = null;
const IDLE_SCREENS = ["scr-routine", "scr-stickers", "scr-games", "scr-dance"];
document.addEventListener("pointerdown", () => { lastTouch = Date.now(); }, { passive: true });

function screen(id, cls, inner) {
  let s = $(id);
  if (!s) { s = el("section", "screen " + (cls || "")); s.id = id; document.body.appendChild(s); }
  s.innerHTML = `<button class="home-btn" aria-label="Home">${ICONS.home}</button>` + inner;
  s.querySelector(".home-btn").addEventListener("click", () => { Sound.sfx.pop(); closeScreens(); });
  return s;
}
function openScreen(s, onClose) {
  closeScreens();
  s.classList.remove("hidden");
  current = s.id; cleanup = onClose || null; lastTouch = Date.now();
}
function closeScreens() {
  if (cleanup) { const c = cleanup; cleanup = null; try { c(); } catch (e) { /* ignore */ } }
  document.querySelectorAll(".screen").forEach((s) => s.classList.add("hidden"));
  document.querySelectorAll(".overlay.results").forEach((o) => o.remove());
  if (current) { current = null; mode = ""; tick(); } // redraw the clock and restore its brightness
}

// ---------------------------------------------------------------------------
// Routines
// ---------------------------------------------------------------------------
function openRoutine(kind) {
  const items = String(settings[kind + "Routine"] || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 8);
  const key = dayKey() + ":" + kind;
  // forget routines older than 3 days
  Object.keys(state.routines).forEach((k) => { if (k.slice(0, 10) < dayKey(new Date(Date.now() - 3 * 86400000))) delete state.routines[k]; });
  const done = state.routines[key] || (state.routines[key] = []);
  const title = kind === "bed" ? "Bedtime checklist" : "Morning checklist";
  const s = screen("scr-routine", "routine " + kind, `
    <h1>${title}</h1>
    <div class="routine-grid">${items.map((it, i) => {
      const icon = /^\p{Extended_Pictographic}/u.test(it) ? it.split(" ")[0] : "⭐";
      const label = icon === "⭐" ? it : it.slice(icon.length).trim();
      return `<button class="routine-card ${done[i] ? "done" : ""}" data-i="${i}"><span class="ricon">${icon}</span><span class="rlabel">${esc(label)}</span><span class="check">✓</span></button>`;
    }).join("")}</div>
    <div class="routine-foot"></div>`);
  const foot = s.querySelector(".routine-foot");
  const allDone = () => items.length && items.every((_, i) => done[i]);
  const renderFoot = () => {
    if (!allDone()) { foot.innerHTML = `<p>Tap each one when you finish it. Every one is worth a star!</p>`; return; }
    foot.innerHTML = kind === "bed"
      ? `<p>All done! Time to snuggle in.</p><button class="big-btn" id="goSleepy">Sleepy time ${ICONS.moon}</button>`
      : `<p>All done! You're ready for a great day!</p>`;
    const g = $("goSleepy"); if (g) g.addEventListener("click", openSleepy);
  };
  renderFoot();
  s.querySelectorAll(".routine-card").forEach((c) => c.addEventListener("click", (e) => {
    const i = +c.dataset.i;
    if (done[i]) return;
    done[i] = true; c.classList.add("done"); saveState();
    Sound.sfx.ding(); sparkles(e.clientX, e.clientY, 10);
    addStars(1, items[i].replace(/^\S+\s/, ""));
    if (allDone()) {
      setTimeout(() => { Sound.sfx.fanfare(); confetti(60); addStars(2, "All done bonus!");
        speak(kind === "bed" ? `Great job ${settings.name}! Sweet dreams.` : `Great job ${settings.name}! Have an awesome day!`); }, 700);
    }
    renderFoot();
  }));
  openScreen(s);
}

// ---------------------------------------------------------------------------
// Sleepy Time: sleep sounds + night light
// ---------------------------------------------------------------------------
const SLEEP_SOUNDS = [["lullaby", "Lullaby"], ["rain", "Rain"], ["ocean", "Ocean"], ["fan", "Fan"], ["", "Quiet"]];
const LIGHTS = [["#ff8fc8", "Pink"], ["#b48cff", "Purple"], ["#6fb7ff", "Blue"], ["#ffb35c", "Warm"], ["#5fe0b0", "Mint"]];
const TIMERS = [[15, "15 min"], [30, "30 min"], [60, "1 hour"], [0, "All night"]];
const sleepyPrefs = Object.assign({ sound: "lullaby", light: "#ff8fc8", timer: 30, vol: 0.5 }, state.sleepy || {});

function openSleepy() {
  const opt = (list, key) => list.map(([v, label]) =>
    `<button class="chip ${sleepyPrefs[key] === v ? "on" : ""}" data-k="${key}" data-v="${v}" ${key === "light" ? `style="--chip:${v}"` : ""}>${label}</button>`).join("");
  const s = screen("scr-sleepy", "sleepy", `
    <div class="sleepy-setup">
      <h1>Sleepy time</h1>
      <div class="opt-row"><b>Sound</b>${opt(SLEEP_SOUNDS, "sound")}</div>
      <div class="opt-row"><b>Night light</b>${opt(LIGHTS, "light")}</div>
      <div class="opt-row"><b>Sound stops</b>${opt(TIMERS, "timer")}</div>
      <button class="big-btn" id="sleepGo">Goodnight ${ICONS.moon}</button>
    </div>
    <div class="nightlight hidden"><div class="glow"></div><div class="nl-time"></div><button class="nl-stop hidden">Stop</button></div>`);
  s.querySelectorAll(".chip").forEach((c) => c.addEventListener("click", () => {
    const k = c.dataset.k, v = k === "timer" ? Number(c.dataset.v) : c.dataset.v;
    sleepyPrefs[k] = v; state.sleepy = sleepyPrefs; saveState();
    s.querySelectorAll(`.chip[data-k="${k}"]`).forEach((x) => x.classList.toggle("on", x === c));
    Sound.sfx.pop();
    if (k === "sound") { if (v) Sound.startSleep(v, sleepyPrefs.vol); else Sound.stopSleep(0.5); setTimeout(() => { if (!s.querySelector(".nightlight:not(.hidden)")) Sound.stopSleep(1); }, 4000); }
  }));
  let stopTimer = null, clockTimer = null, hideTimer = null;
  $("sleepGo").addEventListener("click", () => {
    s.querySelector(".sleepy-setup").classList.add("hidden");
    const nl = s.querySelector(".nightlight");
    nl.classList.remove("hidden");
    nl.style.setProperty("--nl", sleepyPrefs.light);
    native.setBrightness(Math.min(0.3, Math.max(0.05, settings.nightBrightness / 50)));
    if (sleepyPrefs.sound) Sound.startSleep(sleepyPrefs.sound, sleepyPrefs.vol);
    if (sleepyPrefs.timer) stopTimer = setTimeout(() => Sound.stopSleep(20), sleepyPrefs.timer * 60000);
    const showTime = () => { const d = new Date(); const f = formatHM(d.getHours(), d.getMinutes()); s.querySelector(".nl-time").textContent = `${f.hm} ${f.ampm}`; };
    showTime(); clockTimer = setInterval(showTime, 10000);
    speak(`Goodnight ${settings.name}. Sweet dreams.`);
    nl.addEventListener("click", (e) => {
      if (e.target.classList.contains("nl-stop")) { closeScreens(); return; }
      s.querySelector(".nl-stop").classList.remove("hidden");
      s.querySelector(".home-btn").classList.add("show");
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { s.querySelector(".nl-stop").classList.add("hidden"); s.querySelector(".home-btn").classList.remove("show"); }, 5000);
    });
  });
  openScreen(s, () => { clearTimeout(stopTimer); clearInterval(clockTimer); clearTimeout(hideTimer); Sound.stopSleep(1); });
}

// ---------------------------------------------------------------------------
// Freeze Dance party
// ---------------------------------------------------------------------------
function openDance() {
  const s = screen("scr-dance", "dance", `
    <div class="stage-lights"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="dance-hero">${heroHTML(settings.character, "sing", customPicture)}</div>
    <div class="lightsticks"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div class="dance-msg">Dance party!</div>
    <div class="dance-bar"><i></i></div>`);
  const msg = s.querySelector(".dance-msg"), bar = s.querySelector(".dance-bar i");
  const LENGTH = 45000;
  let start = Date.now(), freezeAt = start + 7000 + Math.random() * 4000, frozen = false, timers = [];
  const onBeat = () => { s.classList.remove("pulse"); void s.offsetWidth; s.classList.add("pulse"); };
  Sound.startBeat(onBeat);
  speak("Freeze dance! Dance when the music plays, and freeze when it stops!");
  msg.textContent = "Dance when the music plays!";
  const loop = setInterval(() => {
    const t = Date.now();
    bar.style.width = Math.min(100, ((t - start) / LENGTH) * 100) + "%";
    if (t - start >= LENGTH) { finish(); return; }
    if (!frozen && t >= freezeAt) {
      frozen = true; Sound.stopBeat(); s.classList.add("frozen");
      msg.textContent = "FREEZE!"; Sound.sfx.whoosh();
      timers.push(setTimeout(() => {
        frozen = false; s.classList.remove("frozen"); msg.textContent = ["Dance!", "Go go go!", "Shake it!", "Jump!", "Spin!"][Math.floor(Math.random() * 5)];
        Sound.startBeat(onBeat); freezeAt = Date.now() + 6000 + Math.random() * 5000;
      }, 2500 + Math.random() * 1500));
    }
  }, 200);
  s.addEventListener("pointerdown", (e) => sparkles(e.clientX, e.clientY, 6));
  function finish() {
    clearInterval(loop); Sound.stopBeat();
    msg.textContent = "Amazing dancing!"; Sound.sfx.fanfare(); confetti(60);
    if (state.danceDay !== dayKey()) { state.danceDay = dayKey(); saveState(); addStars(1, "Dance party!"); }
    timers.push(setTimeout(closeScreens, 4000));
  }
  openScreen(s, () => { clearInterval(loop); timers.forEach(clearTimeout); Sound.stopBeat(); });
}

// ---------------------------------------------------------------------------
// Games hub + play-time limit
// ---------------------------------------------------------------------------
function gameSecondsLeft() {
  if (state.gameDay !== dayKey()) { state.gameDay = dayKey(); state.gameSec = 0; saveState(); }
  return Math.max(0, Number(settings.gameMinutes) * 60 - state.gameSec);
}
let playClock = null;
function startPlayClock() {
  stopPlayClock();
  playClock = setInterval(() => { state.gameSec += 5; saveState(); }, 5000);
}
function stopPlayClock() { clearInterval(playClock); playClock = null; }

function openGames() {
  const left = gameSecondsLeft();
  const mins = Math.ceil(left / 60);
  const s = screen("scr-games", "games", `
    <h1>Games</h1>
    ${left <= 0 ? `<p class="games-over">Game time is all done for today. Come back tomorrow!</p>` : `<p class="games-left">${mins} minute${mins === 1 ? "" : "s"} of play left today</p>`}
    <div class="game-cards">
      <button class="game-card catch" data-g="catch" ${left <= 0 ? "disabled" : ""}>
        <div class="gc-art">${star5svg("9vh")}${squishySVG(SQUISHY_KINDS[1], false)}</div>
        <b>Star Catch</b><small>Best: ${state.bestCatch}</small></button>
      <button class="game-card bop" data-g="bop" ${left <= 0 ? "disabled" : ""}>
        <div class="gc-art">${grumbleSVG(275, false)}</div>
        <b>Grumble Bop</b><small>Best: ${state.bestBop}</small></button>
    </div>`);
  s.querySelectorAll(".game-card").forEach((c) => c.addEventListener("click", () => {
    Sound.sfx.pop(); c.dataset.g === "catch" ? startCatch() : startBop();
  }));
  openScreen(s);
}

function showResults(title, score, isBest, earned, again) {
  const o = el("div", "overlay results", `<div class="unlock-card">
    <h2>${esc(title)}</h2><p class="score">${score}</p>
    ${isBest ? `<p class="best">New best score!</p>` : ""}
    ${earned ? `<p>You earned ${earned} ${star5svg("4vh")}</p>` : `<p>Great try!</p>`}
    <div class="row"><button class="big-btn again">Play again</button><button class="big-btn alt done">Done</button></div></div>`);
  document.body.appendChild(o);
  Sound.sfx.fanfare(); if (isBest) confetti(50);
  if (earned) addStars(earned, title);
  o.querySelector(".again").addEventListener("click", () => { o.remove(); if (gameSecondsLeft() > 0) again(); else openGames(); });
  o.querySelector(".done").addEventListener("click", () => { o.remove(); openGames(); });
}

// ---------------------------------------------------------------------------
// Game 1: Star Catch (canvas)
// ---------------------------------------------------------------------------
function startCatch() {
  const s = screen("scr-catch", "catch-game", `<canvas></canvas>
    <div class="hud"><span class="hud-score">0</span><span class="hud-time">40</span></div>
    <div class="game-tip">Slide the squishy to catch the falling stars!</div>`);
  const cv = s.querySelector("canvas"), g = cv.getContext("2d");
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W = 0, H = 0;
  const resize = () => { W = s.clientWidth; H = s.clientHeight; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const basket = new Image();
  basket.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(squishySVG(SQUISHY_KINDS[Math.floor(Math.random() * 5)], false));
  let bx = 0.5, items = [], score = 0, startT = 0, lastT = 0, spawnT = 0, raf = 0, over = false;
  const DURATION = 40;
  const move = (e) => { bx = Math.min(1, Math.max(0, e.clientX / W)); };
  s.addEventListener("pointermove", move); s.addEventListener("pointerdown", move);

  function drawStar(x, y, r, color, rot) {
    g.save(); g.translate(x, y); g.rotate(rot); g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fillStyle = color; g.shadowColor = color; g.shadowBlur = 12; g.fill(); g.restore();
  }
  function frame(t) {
    if (over) return;
    if (!startT) { startT = lastT = t; }
    const dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
    const el_ = (t - startT) / 1000, left = Math.max(0, DURATION - el_);
    s.querySelector(".hud-time").textContent = Math.ceil(left);
    if (el_ > 2.5) s.querySelector(".game-tip").classList.add("hidden");
    g.clearRect(0, 0, W, H);
    // spawn
    spawnT -= dt;
    if (spawnT <= 0) {
      const rainbow = Math.random() < 0.08;
      items.push({ x: 0.06 + Math.random() * 0.88, y: -30, r: H * (rainbow ? 0.055 : 0.045), v: H * (0.28 + el_ / 90 + Math.random() * 0.12), rot: 0, spin: (Math.random() - 0.5) * 4, rainbow });
      spawnT = Math.max(0.35, 0.9 - el_ / 60);
    }
    const size = H * 0.2, bxPx = bx * W, byPx = H - size * 0.62;
    items.forEach((it) => {
      it.y += it.v * dt; it.rot += it.spin * dt;
      const color = it.rainbow ? `hsl(${(t / 4) % 360} 95% 65%)` : "#ffe066";
      drawStar(it.x * W, it.y, it.r, color, it.rot);
      if (!it.hit && it.y > byPx - size * 0.35 && it.y < byPx + size * 0.2 && Math.abs(it.x * W - bxPx) < size * 0.55) {
        it.hit = true; score += it.rainbow ? 3 : 1;
        Sound.sfx[it.rainbow ? "fanfare" : "coin"]();
        sparkles(it.x * W, it.y, it.rainbow ? 14 : 5);
        s.querySelector(".hud-score").textContent = score;
      }
    });
    items = items.filter((it) => !it.hit && it.y < H + 40);
    if (basket.complete) g.drawImage(basket, bxPx - size / 2, byPx - size / 2, size, size);
    if (left <= 0) { end(); return; }
    raf = requestAnimationFrame(frame);
  }
  function end() {
    over = true; cancelAnimationFrame(raf); stopPlayClock();
    const best = score > state.bestCatch; if (best) { state.bestCatch = score; saveState(); }
    showResults("Star Catch", score, best, Math.min(3, Math.floor(score / 10)), startCatch);
  }
  openScreen(s, () => { over = true; cancelAnimationFrame(raf); stopPlayClock(); });
  resize(); startPlayClock(); raf = requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Game 2: Grumble Bop (whack-a-mole on a stage)
// ---------------------------------------------------------------------------
function startBop() {
  const s = screen("scr-bop", "bop-game", `
    <div class="hud"><span class="hud-score">0</span><span class="hud-time">30</span></div>
    <div class="game-tip">Bop the grumpy Grumbles! High-five the Star Hunters!</div>
    <div class="holes">${Array.from({ length: 6 }, (_, i) => `<div class="hole" data-i="${i}"><div class="mon"></div><div class="rim"></div></div>`).join("")}</div>`);
  const holes = [...s.querySelectorAll(".hole")];
  let score = 0, over = false, timers = [];
  const startT = Date.now(), DURATION = 30000;
  const setScore = () => { s.querySelector(".hud-score").textContent = score; };
  function pop() {
    if (over) return;
    const free = holes.filter((h) => !h.classList.contains("up"));
    if (free.length) {
      const h = free[Math.floor(Math.random() * free.length)];
      const friend = Math.random() < 0.15;
      const mon = h.querySelector(".mon");
      mon.innerHTML = friend
        ? `<svg viewBox="15 14 90 90">${idolSVG(STAR_HUNTERS[Math.floor(Math.random() * 3)], "awake", "b" + Math.random().toString(36).slice(2, 6))}</svg>`
        : grumbleSVG(280 + Math.floor(Math.random() * 70), false);
      h.dataset.kind = friend ? "friend" : "grumble"; h.dataset.hit = "";
      h.classList.add("up");
      const elapsed = Date.now() - startT;
      timers.push(setTimeout(() => h.classList.remove("up"), Math.max(650, 1300 - elapsed / 40)));
    }
    const elapsed = Date.now() - startT;
    timers.push(setTimeout(pop, Math.max(380, 900 - elapsed / 45)));
  }
  holes.forEach((h) => h.addEventListener("pointerdown", (e) => {
    if (!h.classList.contains("up") || h.dataset.hit) return;
    h.dataset.hit = "1";
    if (h.dataset.kind === "friend") { score += 2; Sound.sfx.ding(); floatText(e.clientX, e.clientY, "High five! +2"); }
    else { score += 1; Sound.sfx.bop(); h.querySelector(".mon").innerHTML = grumbleSVG(270, true); floatText(e.clientX, e.clientY, "Bop!"); }
    sparkles(e.clientX, e.clientY, 8); setScore();
    timers.push(setTimeout(() => h.classList.remove("up"), 250));
  }));
  const clock = setInterval(() => {
    const left = Math.max(0, DURATION - (Date.now() - startT));
    s.querySelector(".hud-time").textContent = Math.ceil(left / 1000);
    if (Date.now() - startT > 2500) s.querySelector(".game-tip").classList.add("hidden");
    if (left <= 0) end();
  }, 200);
  function end() {
    if (over) return; over = true; clearInterval(clock); timers.forEach(clearTimeout); stopPlayClock();
    const best = score > state.bestBop; if (best) { state.bestBop = score; saveState(); }
    showResults("Grumble Bop", score, best, Math.min(3, Math.floor(score / 8)), startBop);
  }
  openScreen(s, () => { over = true; clearInterval(clock); timers.forEach(clearTimeout); stopPlayClock(); });
  startPlayClock(); timers.push(setTimeout(pop, 800));
}
function floatText(x, y, text) {
  const t = el("div", "float-text", esc(text));
  t.style.left = x + "px"; t.style.top = y + "px";
  document.body.appendChild(t); setTimeout(() => t.remove(), 900);
}

// ---------------------------------------------------------------------------
// Sticker book
// ---------------------------------------------------------------------------
function openStickers() {
  const have = stickersUnlocked();
  const next = STICKERS[have];
  const s = screen("scr-stickers", "stickers", `
    <h1>Sticker book</h1>
    <p class="sb-sub">${star5svg("3.4vh")} ${state.stars} stars &nbsp;·&nbsp; ${have} of ${STICKERS.length} stickers</p>
    ${next ? `<div class="sb-next"><span>Next sticker in ${next.at - state.total} star${next.at - state.total === 1 ? "" : "s"}</span><div class="sb-bar"><i style="width:${Math.round(((state.total - (STICKERS[have - 1] ? STICKERS[have - 1].at : 0)) / (next.at - (STICKERS[have - 1] ? STICKERS[have - 1].at : 0))) * 100)}%"></i></div></div>` : `<div class="sb-next"><span>You collected every sticker!</span></div>`}
    <div class="sb-grid">${STICKERS.map((st, i) => `<div class="sticker ${i < have ? "got" : "locked"}" title="${esc(st.name)}">${i < have ? st.draw() : '<div class="mystery">?</div>'}<small>${i < have ? esc(st.name) : `${st.at} ${star5svg("1.8vh")}`}</small></div>`).join("")}</div>`);
  s.querySelectorAll(".sticker.got").forEach((st) => st.addEventListener("click", () => {
    st.classList.remove("wiggle"); void st.offsetWidth; st.classList.add("wiggle"); Sound.sfx.pop();
  }));
  openScreen(s);
}

// ---------------------------------------------------------------------------
// Wake-up: challenge stars, rewards, streak, spoken greeting
// ---------------------------------------------------------------------------
let snoozedThisRing = false;
const _onAlarmRing = window.onAlarmRing;
window.onAlarmRing = function () {
  closeScreens();
  _onAlarmRing();
  const ring = $("ring"), up = $("btnUp");
  ring.querySelectorAll(".wake-star").forEach((w) => w.remove());
  if (!settings.wakeChallenge) { up.classList.remove("hidden"); return; }
  up.classList.add("hidden");
  let left = 3;
  const tip = el("div", "wake-star-tip", "Tap the 3 stars to wake up!");
  tip.classList.add("wake-star"); ring.appendChild(tip);
  for (let i = 0; i < 3; i++) {
    const w = el("button", "wake-star", star5svg());
    w.style.left = (10 + i * 30 + Math.random() * 12) + "%";
    w.style.top = (18 + Math.random() * 40) + "%";
    w.style.animationDelay = (-Math.random() * 2) + "s";
    w.addEventListener("click", (e) => {
      sparkles(e.clientX, e.clientY, 12); Sound.sfx.ding(); w.remove();
      if (--left === 0) { tip.remove(); up.classList.remove("hidden"); }
    });
    ring.appendChild(w);
  }
};

function noteSnooze() { snoozedThisRing = true; }

function finishWake() {
  native.stopAlarm();
  $("ring").classList.add("hidden");
  const today = dayKey(), yesterday = dayKey(new Date(Date.now() - 86400000));
  if (state.lastWake !== today) {
    state.streak = state.lastWake === yesterday ? state.streak + 1 : 1;
    state.lastWake = today; saveState();
  }
  const earned = snoozedThisRing ? 1 : 3;
  const party = $("party");
  $("partyText").innerHTML = `${esc(pick(PARTY_TEXT))}<span class="party-sub">+${earned} ${star5svg("6vh")} ${snoozedThisRing ? "" : "No-snooze bonus!"}${state.streak > 1 ? `<br>${state.streak} mornings in a row!` : ""}</span>`;
  party.classList.remove("hidden");
  confetti(80); Sound.sfx.fanfare();
  setTimeout(() => { party.classList.add("hidden"); addStars(earned, snoozedThisRing ? "Good morning!" : "No snooze!"); }, 4500);
  const now = new Date(), ev = nextEvent(now);
  speak(`Good morning ${settings.name}! Today is ${DAY_NAMES[now.getDay()]}, ${MONTHS[now.getMonth()]} ${ordinal(now.getDate())}. ${spokenTime(now)} ${ev ? countdownText(ev).replace(/^\S+\s/, "") : ""}`);
  snoozedThisRing = false;
  tick();
}

// ---------------------------------------------------------------------------
// Parent settings additions
// ---------------------------------------------------------------------------
(function extendSettings() {
  const card = document.querySelector("#settings .card");
  const anchor = card.querySelector(".row.end");
  const box = el("div", "settings-extra", `
    <h3>Routines</h3>
    <div class="grid">
      <label class="field">Bedtime checklist (one per line, emoji first)<textarea id="sBedR" rows="5"></textarea></label>
      <label class="field">Morning checklist<textarea id="sMornR" rows="5"></textarea></label>
    </div>
    <h3>Countdowns</h3>
    <div class="grid">
      <label class="field">Her birthday<input id="sBday" type="date"></label>
      <label class="field">Special days (emoji name | MM-DD)<textarea id="sEvents" rows="3"></textarea></label>
    </div>
    <h3>Play &amp; wake-up</h3>
    <div class="grid">
      <label class="field">Game time per day
        <select id="sGameMin"><option value="0">Games off</option><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option></select></label>
      <label class="field check"><input id="sChallenge" type="checkbox"> Wake-up challenge: tap 3 stars before "I'm up!" shows</label>
      <label class="field check"><input id="sTalk" type="checkbox"> Talking clock (says good morning, the date, and the time when tapped)</label>
    </div>
    <h3>Stars</h3>
    <div class="row" style="justify-content:flex-start"><span id="sStars"></span>
      <button id="sAddStars">Give 5 stars</button><button id="sResetStars">Reset stars &amp; stickers</button></div>`);
  card.insertBefore(box, anchor);
  const showStars = () => { $("sStars").textContent = `${state.stars} stars · ${stickersUnlocked()} stickers · ${state.streak}-day streak`; };
  $("sAddStars").addEventListener("click", () => { addStars(5, "Gift from a grown-up"); showStars(); });
  let resetArmed = false;
  $("sResetStars").addEventListener("click", (e) => {
    if (!resetArmed) { resetArmed = true; e.target.textContent = "Tap again to reset"; setTimeout(() => { resetArmed = false; e.target.innerHTML = "Reset stars &amp; stickers"; }, 3000); return; }
    Object.assign(state, { stars: 0, total: 0, streak: 0, seen: 0, bestCatch: 0, bestBop: 0 }); saveState(); updateStarCount(false); showStars();
    e.target.innerHTML = "Reset stars &amp; stickers"; resetArmed = false;
  });

  const _open = openSettings;
  openSettings = function () {
    _open();
    $("sBedR").value = settings.bedRoutine; $("sMornR").value = settings.morningRoutine;
    $("sBday").value = settings.birthday || ""; $("sEvents").value = settings.events;
    $("sGameMin").value = String(settings.gameMinutes);
    $("sChallenge").checked = !!settings.wakeChallenge; $("sTalk").checked = !!settings.talking;
    showStars();
  };
  const _read = readForm;
  readForm = function () {
    const s = _read();
    s.bedRoutine = $("sBedR").value; s.morningRoutine = $("sMornR").value;
    s.birthday = $("sBday").value; s.events = $("sEvents").value;
    s.gameMinutes = Number($("sGameMin").value);
    s.wakeChallenge = $("sChallenge").checked; s.talking = $("sTalk").checked;
    return s;
  };
})();

featuresTick();

// Preview helpers (browser only): ?screen=bed|morning|sleepy|dance|games|catch|bop|stickers
(function () {
  if (window.Android) return;
  const p = new URLSearchParams(location.search).get("screen");
  const map = { bed: () => openRoutine("bed"), morning: () => openRoutine("morning"), sleepy: openSleepy, dance: openDance, games: openGames, catch: startCatch, bop: startBop, stickers: openStickers };
  if (map[p]) setTimeout(map[p], 300);
})();
