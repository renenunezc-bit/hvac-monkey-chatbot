// Original artwork drawn as inline SVG so it stays crisp on any screen and works offline.

function unicornSVG(state) {
  // state: "awake" | "sleep" | "sing"
  const sleeping = state === "sleep";
  const singing = state === "sing";
  const eye = sleeping
    ? '<path d="M141 84 q9 8 18 0" stroke="#3b1d4a" stroke-width="4" fill="none" stroke-linecap="round"/>'
    : '<ellipse cx="150" cy="82" rx="7.5" ry="10" fill="#3b1d4a"/>' +
      '<circle cx="152.5" cy="78" r="3" fill="#fff"/><circle cx="147.5" cy="86" r="1.5" fill="#fff"/>' +
      '<path d="M143 72 l-5 -5 M148 70 l-2 -6 M154 70 l1 -6" stroke="#3b1d4a" stroke-width="2.5" stroke-linecap="round"/>';
  const mouth = singing
    ? '<ellipse cx="176" cy="112" rx="7" ry="8" fill="#c2185b"/><ellipse cx="176" cy="115" rx="4" ry="3" fill="#ff8fb8"/>'
    : sleeping
      ? '<path d="M170 113 q6 3 11 0" stroke="#b0577f" stroke-width="3" fill="none" stroke-linecap="round"/>'
      : '<path d="M167 110 q9 10 18 0" stroke="#b0577f" stroke-width="3.5" fill="none" stroke-linecap="round"/>';
  const extra = sleeping
    ? '<g class="zzz" fill="#fff" font-weight="900" font-family="system-ui,sans-serif">' +
      '<text x="180" y="62" font-size="20">z</text><text x="192" y="46" font-size="26">z</text><text x="202" y="30" font-size="32">Z</text></g>'
    : singing
      ? '<g class="mic"><rect x="196" y="108" width="7" height="44" rx="3.5" transform="rotate(-20 199 130)" fill="#6b4c9a"/>' +
        '<circle cx="190" cy="104" r="12" fill="#c9b8ff" stroke="#6b4c9a" stroke-width="3"/>' +
        '<path d="M182 100 h16 M182 106 h16" stroke="#6b4c9a" stroke-width="2"/></g>' +
        '<g class="notes" fill="#ff5fa2"><path d="M20 40 v-24 l16 -4 v22" stroke="#ff5fa2" stroke-width="4" fill="none"/><circle cx="16" cy="40" r="6"/><circle cx="32" cy="34" r="6"/></g>'
      : "";
  return `
<svg viewBox="0 0 230 220" xmlns="http://www.w3.org/2000/svg" class="unicorn-svg ${state}">
  <defs>
    <linearGradient id="hornG" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0" stop-color="#ffd36e"/><stop offset="1" stop-color="#fff3b0"/>
    </linearGradient>
    <linearGradient id="bodyG" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#fbe7f3"/>
    </linearGradient>
  </defs>
  <!-- tail -->
  <g class="tail">
    <circle cx="36" cy="128" r="18" fill="#ff8fc8"/><circle cx="26" cy="150" r="16" fill="#c79bff"/>
    <circle cx="34" cy="170" r="14" fill="#8fd3ff"/><circle cx="22" cy="112" r="12" fill="#ffd36e"/>
  </g>
  <!-- legs -->
  <rect x="58" y="168" width="22" height="40" rx="11" fill="url(#bodyG)" stroke="#f0bcd8" stroke-width="3"/>
  <rect x="112" y="168" width="22" height="40" rx="11" fill="url(#bodyG)" stroke="#f0bcd8" stroke-width="3"/>
  <rect x="58" y="198" width="22" height="12" rx="6" fill="#c79bff"/>
  <rect x="112" y="198" width="22" height="12" rx="6" fill="#c79bff"/>
  <!-- body -->
  <ellipse cx="96" cy="150" rx="62" ry="42" fill="url(#bodyG)" stroke="#f0bcd8" stroke-width="3"/>
  <ellipse cx="80" cy="140" rx="10" ry="6" fill="#ffd1e8" opacity=".9"/>
  <ellipse cx="104" cy="160" rx="6" ry="4" fill="#d9c8ff" opacity=".9"/>
  <!-- neck + head -->
  <path d="M110 120 Q118 90 128 70 L160 96 Q150 130 140 140 Z" fill="url(#bodyG)" stroke="#f0bcd8" stroke-width="3"/>
  <ellipse cx="142" cy="84" rx="44" ry="40" fill="url(#bodyG)" stroke="#f0bcd8" stroke-width="3"/>
  <ellipse cx="172" cy="104" rx="26" ry="21" fill="#ffe1ef" stroke="#f0bcd8" stroke-width="3"/>
  <circle cx="180" cy="98" r="2.6" fill="#d77aa6"/>
  <!-- horn -->
  <g class="horn">
    <polygon points="128,50 150,46 151,2" fill="url(#hornG)" stroke="#f2b84b" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M131 40 l17 -4 M135 28 l14 -3 M140 16 l10 -2" stroke="#f2b84b" stroke-width="2.5" stroke-linecap="round"/>
  </g>
  <!-- ear -->
  <polygon points="112,56 118,30 132,52" fill="#fff" stroke="#f0bcd8" stroke-width="3" stroke-linejoin="round"/>
  <polygon points="117,50 120,38 127,50" fill="#ffc2de"/>
  <!-- mane -->
  <g class="mane">
    <circle cx="112" cy="56" r="15" fill="#ff8fc8"/><circle cx="102" cy="74" r="15" fill="#c79bff"/>
    <circle cx="104" cy="94" r="14" fill="#8fd3ff"/><circle cx="110" cy="112" r="13" fill="#ffd36e"/>
    <circle cx="126" cy="48" r="10" fill="#ff8fc8"/><circle cx="96" cy="58" r="9" fill="#ffb3d9"/>
  </g>
  ${eye}
  <ellipse cx="160" cy="104" rx="9" ry="6" fill="#ff9cc7" opacity=".7"/>
  ${mouth}
  ${extra}
</svg>`;
}

const SQUISHY_KINDS = [
  { kind: "strawberry", fill: "#ff7aa8", shade: "#ff5c93" },
  { kind: "kitty", fill: "#ffd1e6", shade: "#ffb3d4" },
  { kind: "bunny", fill: "#e6d6ff", shade: "#cdb5ff" },
  { kind: "bun", fill: "#fff0c7", shade: "#ffe08a" },
  { kind: "cloud", fill: "#cdeeff", shade: "#a6defc" },
];

function squishySVG(s, sleeping) {
  const body = "M50 20 C80 20 94 40 94 62 C94 84 76 94 50 94 C24 94 6 84 6 62 C6 40 20 20 50 20Z";
  let top = "";
  if (s.kind === "strawberry") {
    top = '<path d="M34 22 l8 -12 l8 10 l8 -10 l8 12 Z" fill="#5fcf7a"/>';
  } else if (s.kind === "kitty") {
    top = `<path d="M16 38 L20 8 L42 24 Z M84 38 L80 8 L58 24 Z" fill="${s.fill}" stroke="${s.shade}" stroke-width="3" stroke-linejoin="round"/>`;
  } else if (s.kind === "bunny") {
    top = `<ellipse cx="34" cy="10" rx="9" ry="20" fill="${s.fill}" stroke="${s.shade}" stroke-width="3"/>` +
          `<ellipse cx="66" cy="10" rx="9" ry="20" fill="${s.fill}" stroke="${s.shade}" stroke-width="3"/>`;
  } else if (s.kind === "bun") {
    top = '<path d="M50 6 l4 9 l10 1 l-8 6 l3 10 l-9 -6 l-9 6 l3 -10 l-8 -6 l10 -1 Z" fill="#ff8fc8"/>';
  } else if (s.kind === "cloud") {
    top = `<circle cx="32" cy="26" r="14" fill="${s.fill}"/><circle cx="62" cy="22" r="17" fill="${s.fill}"/>`;
  }
  const seeds = s.kind === "strawberry"
    ? '<g fill="#ffe08a"><ellipse cx="26" cy="46" rx="2" ry="3"/><ellipse cx="74" cy="46" rx="2" ry="3"/><ellipse cx="22" cy="70" rx="2" ry="3"/><ellipse cx="78" cy="72" rx="2" ry="3"/><ellipse cx="50" cy="84" rx="2" ry="3"/></g>'
    : "";
  const eyes = sleeping
    ? '<path d="M32 58 q5 5 10 0 M58 58 q5 5 10 0" stroke="#3b1d4a" stroke-width="3" fill="none" stroke-linecap="round"/>'
    : '<circle cx="37" cy="58" r="5" fill="#3b1d4a"/><circle cx="63" cy="58" r="5" fill="#3b1d4a"/>' +
      '<circle cx="38.5" cy="56" r="1.8" fill="#fff"/><circle cx="64.5" cy="56" r="1.8" fill="#fff"/>';
  return `
<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  ${top}
  <path d="${body}" fill="${s.fill}" stroke="${s.shade}" stroke-width="3"/>
  <ellipse cx="34" cy="36" rx="10" ry="5" fill="#fff" opacity=".6"/>
  ${seeds}${eyes}
  <ellipse cx="27" cy="68" rx="6" ry="3.5" fill="#ff6fa8" opacity=".55"/>
  <ellipse cx="73" cy="68" rx="6" ry="3.5" fill="#ff6fa8" opacity=".55"/>
  <path d="M44 67 q6 6 12 0" stroke="#3b1d4a" stroke-width="3" fill="none" stroke-linecap="round"/>
</svg>`;
}

// ---------------------------------------------------------------------------
// "Star Hunters": an original K-pop idol demon-hunter trio (Hana, Seri, Nari).
// ---------------------------------------------------------------------------
const STAR_HUNTERS = [
  { name: "Hana", hair: "#ff5fa8", hairDark: "#d93c86", trim: "#ff8fc8", style: "bob" },
  { name: "Seri", hair: "#3fd6b4", hairDark: "#1fa98a", trim: "#7dffd9", style: "ponytail" },
  { name: "Nari", hair: "#a77bff", hairDark: "#7b52d9", trim: "#c9b0ff", style: "buns" },
];

function idolSVG(m, state, uid) {
  const sleeping = state === "sleep", singing = state === "sing";
  const skin = "#ffe2cf", skinLine = "#f0b9a0";
  // Hair behind the head
  let back = "", front = "";
  if (m.style === "bob") {
    back = `<path d="M20 64 Q18 22 60 20 Q102 22 100 64 L100 92 Q90 100 80 92 L40 92 Q30 100 20 92 Z" fill="${m.hair}"/>`;
    front = `<path d="M24 58 Q30 26 60 26 Q92 26 96 58 Q84 44 70 46 Q62 36 52 46 Q36 42 24 58 Z" fill="${m.hair}"/>` +
      `<path d="M84 34 l3 6 l7 1 l-5 4 l1.5 7 l-6.5 -3.5 l-6.5 3.5 l1.5 -7 l-5 -4 l7 -1 Z" fill="#fff59d" stroke="#f2b84b" stroke-width="1"/>`;
  } else if (m.style === "ponytail") {
    back = `<path d="M88 30 Q122 34 112 84 Q108 112 96 128 Q104 96 94 70 Z" fill="${m.hair}" stroke="${m.hairDark}" stroke-width="2"/>` +
      `<path d="M22 64 Q20 22 60 20 Q100 22 98 64 L96 80 L24 80 Z" fill="${m.hair}"/>`;
    front = `<path d="M24 60 Q28 24 62 24 Q90 26 96 52 Q76 40 58 44 Q40 40 24 60 Z" fill="${m.hair}"/>` +
      `<circle cx="92" cy="32" r="5" fill="${m.trim}" stroke="#fff" stroke-width="1.5"/>`;
  } else {
    back = `<circle cx="28" cy="24" r="16" fill="${m.hair}" stroke="${m.hairDark}" stroke-width="2"/>` +
      `<circle cx="92" cy="24" r="16" fill="${m.hair}" stroke="${m.hairDark}" stroke-width="2"/>` +
      `<path d="M22 64 Q20 24 60 22 Q100 24 98 64 Q100 100 92 112 L86 80 L34 80 L28 112 Q20 100 22 64 Z" fill="${m.hair}"/>`;
    front = `<path d="M24 60 Q26 28 60 26 Q94 28 96 60 Q88 46 78 48 L72 40 L66 48 Q56 44 46 48 L40 40 L34 50 Q28 52 24 60 Z" fill="${m.hair}"/>`;
  }
  const eyes = sleeping
    ? `<path d="M40 66 q6 6 12 0 M68 66 q6 6 12 0" stroke="#3b1d4a" stroke-width="3" fill="none" stroke-linecap="round"/>`
    : `<ellipse cx="46" cy="64" rx="7" ry="9" fill="#3b1d4a"/><ellipse cx="74" cy="64" rx="7" ry="9" fill="#3b1d4a"/>` +
      `<ellipse cx="46" cy="66" rx="4.5" ry="5.5" fill="${m.hairDark}"/><ellipse cx="74" cy="66" rx="4.5" ry="5.5" fill="${m.hairDark}"/>` +
      `<circle cx="48.5" cy="60" r="2.6" fill="#fff"/><circle cx="76.5" cy="60" r="2.6" fill="#fff"/>` +
      `<circle cx="44" cy="69" r="1.3" fill="#fff"/><circle cx="72" cy="69" r="1.3" fill="#fff"/>`;
  const mouth = singing
    ? `<ellipse cx="60" cy="82" rx="5" ry="6" fill="#c2185b"/>`
    : sleeping
      ? `<path d="M56 82 q4 2 8 0" stroke="#b0577f" stroke-width="2.5" fill="none" stroke-linecap="round"/>`
      : `<path d="M53 79 q7 7 14 0" stroke="#b0577f" stroke-width="2.5" fill="none" stroke-linecap="round"/>`;
  // Prop: glowing star blade (awake), mic (singing), pillow-hug star (sleep)
  const prop = singing
    ? `<g><rect x="94" y="118" width="6" height="30" rx="3" fill="#3b1d4a" transform="rotate(20 97 133)"/>` +
      `<circle cx="92" cy="114" r="9" fill="${m.trim}" stroke="#3b1d4a" stroke-width="2.5"/></g>`
    : sleeping
      ? `<path d="M60 128 l7 14 l15 2 l-11 10 l3 15 l-14 -8 l-14 8 l3 -15 l-11 -10 l15 -2 Z" fill="#fff59d" stroke="#f2b84b" stroke-width="2" opacity=".9"/>`
      : `<g class="blade"><rect x="99" y="96" width="5" height="70" rx="2.5" fill="url(#glow${uid})" transform="rotate(18 101 131)"/>` +
        `<path d="M108 86 l4 8 l9 1 l-7 6 l2 9 l-8 -5 l-8 5 l2 -9 l-7 -6 l9 -1 Z" fill="#fff59d" stroke="#fff" stroke-width="1.5" filter="url(#bloom${uid})"/></g>`;
  return `
  <defs>
    <linearGradient id="glow${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="${m.trim}"/></linearGradient>
    <filter id="bloom${uid}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  ${back}
  <!-- legs + boots -->
  <rect x="46" y="160" width="10" height="26" rx="5" fill="${skin}"/><rect x="64" y="160" width="10" height="26" rx="5" fill="${skin}"/>
  <rect x="43" y="180" width="16" height="14" rx="5" fill="#2a1840"/><rect x="61" y="180" width="16" height="14" rx="5" fill="#2a1840"/>
  <!-- skirt -->
  <path d="M38 148 L82 148 L92 168 L28 168 Z" fill="${m.trim}" stroke="${m.trim}" stroke-width="2.5" stroke-linejoin="round"/>
  <!-- jacket -->
  <path d="M40 104 Q60 96 80 104 L84 150 L36 150 Z" fill="#2a1840" stroke="${m.trim}" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M60 104 L60 150" stroke="${m.trim}" stroke-width="2.5"/>
  <path d="M50 116 l3 6 l6 1 l-4.5 4 l1 6 l-5.5 -3 l-5.5 3 l1 -6 l-4.5 -4 l6 -1 Z" fill="${m.hair}"/>
  <!-- arms -->
  <path d="M40 108 Q28 126 32 142" stroke="#2a1840" stroke-width="10" fill="none" stroke-linecap="round"/>
  <path d="M80 108 Q94 118 98 128" stroke="#2a1840" stroke-width="10" fill="none" stroke-linecap="round"/>
  <circle cx="32" cy="144" r="5.5" fill="${skin}"/><circle cx="99" cy="130" r="5.5" fill="${skin}"/>
  <!-- head -->
  <rect x="54" y="94" width="12" height="12" fill="${skin}"/>
  <circle cx="60" cy="62" r="36" fill="${skin}" stroke="${skinLine}" stroke-width="2"/>
  ${front}
  ${eyes}
  <ellipse cx="38" cy="76" rx="6" ry="3.5" fill="#ff8fb8" opacity=".6"/><ellipse cx="82" cy="76" rx="6" ry="3.5" fill="#ff8fb8" opacity=".6"/>
  ${mouth}
  ${prop}`;
}

function starHuntersSVG(state) {
  const sleeping = state === "sleep";
  const place = [
    { x: 0, y: 18, s: 0.95 },   // Seri (left, back)
    { x: 158, y: 18, s: 0.95 }, // Nari (right, back)
    { x: 76, y: 2, s: 1.05 },   // Hana (center, front)
  ];
  const order = [1, 2, 0];
  const members = order.map((mi, i) =>
    `<g class="idol idol-${i}" transform="translate(${place[i].x} ${place[i].y}) scale(${place[i].s})">${idolSVG(STAR_HUNTERS[mi], state, mi)}</g>`).join("");
  const zzz = sleeping
    ? '<g class="zzz" fill="#fff" font-weight="900" font-family="system-ui,sans-serif"><text x="226" y="50" font-size="18">z</text><text x="242" y="36" font-size="24">z</text><text x="260" y="22" font-size="30">Z</text></g>'
    : "";
  return `<svg viewBox="0 -16 290 230" xmlns="http://www.w3.org/2000/svg" class="unicorn-svg idols ${state}">${members}${zzz}</svg>`;
}

function heroHTML(character, state, customSrc) {
  if (character === "idols") return starHuntersSVG(state);
  if (character === "custom" && customSrc) return `<div class="custom-pic unicorn-svg ${state}"><img src="${customSrc}" alt=""></div>`;
  return unicornSVG(state);
}

// ---------------------------------------------------------------------------
// Dock icons
// ---------------------------------------------------------------------------
const ICONS = {
  moon: '<svg viewBox="0 0 48 48"><path d="M30 6a18 18 0 1 0 12 30A16 16 0 0 1 30 6Z" fill="#fff3b0"/><circle cx="36" cy="12" r="2.5" fill="#fff"/><circle cx="42" cy="22" r="1.6" fill="#fff"/></svg>',
  sun: '<svg viewBox="0 0 48 48"><g stroke="#ffd36e" stroke-width="4" stroke-linecap="round"><path d="M24 3v6M24 39v6M3 24h6M39 24h6M9 9l4 4M35 35l4 4M9 39l4-4M35 13l4-4"/></g><circle cx="24" cy="24" r="10" fill="#ffd36e"/><path d="M19 25q5 5 10 0" stroke="#c2185b" stroke-width="2.5" fill="none" stroke-linecap="round"/></svg>',
  game: '<svg viewBox="0 0 48 48"><rect x="4" y="14" width="40" height="22" rx="11" fill="#c9b0ff"/><path d="M13 21v8M9 25h8" stroke="#3b1d4a" stroke-width="3.5" stroke-linecap="round"/><circle cx="32" cy="22" r="3" fill="#ff5fa2"/><circle cx="37" cy="28" r="3" fill="#3fd6b4"/></svg>',
  music: '<svg viewBox="0 0 48 48"><path d="M18 34V10l22-4v24" stroke="#ff8fc8" stroke-width="4" fill="none" stroke-linejoin="round"/><ellipse cx="13" cy="35" rx="7" ry="5.5" fill="#ff8fc8"/><ellipse cx="35" cy="31" rx="7" ry="5.5" fill="#ff8fc8"/></svg>',
  book: '<svg viewBox="0 0 48 48"><path d="M6 10q9-4 18 2q9-6 18-2v28q-9-4-18 2q-9-6-18-2Z" fill="#fff" stroke="#ff8fc8" stroke-width="3" stroke-linejoin="round"/><path d="M24 12v28" stroke="#ff8fc8" stroke-width="3"/><path d="M14 20l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5Z" fill="#ffd36e"/></svg>',
  home: '<svg viewBox="0 0 48 48"><path d="M6 24 24 8l18 16" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 22v18h24V22" fill="#fff"/><rect x="20" y="29" width="8" height="11" rx="2" fill="#ff5fa2"/></svg>',
};

// ---------------------------------------------------------------------------
// Grumbles: cute grumpy shadow monsters for the Monster Bop game (original)
// ---------------------------------------------------------------------------
function grumbleSVG(hue, bopped) {
  const body = `hsl(${hue} 55% 38%)`, light = `hsl(${hue} 60% 55%)`;
  const face = bopped
    ? '<path d="M34 40 l8 8 M42 40 l-8 8 M58 40 l8 8 M66 40 l-8 8" stroke="#fff" stroke-width="4" stroke-linecap="round"/><ellipse cx="50" cy="64" rx="7" ry="5" fill="#2a1030"/>'
    : '<ellipse cx="50" cy="44" rx="15" ry="16" fill="#fff"/><circle cx="52" cy="47" r="8" fill="#2a1030"/><circle cx="55" cy="43" r="2.5" fill="#fff"/>' +
      '<path d="M34 28 l12 6 M66 28 l-12 6" stroke="#2a1030" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M38 68 q12 -8 24 0" stroke="#2a1030" stroke-width="4" fill="none" stroke-linecap="round"/>' +
      '<path d="M44 66 l3 5 l3 -5" fill="#fff"/>';
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
    <path d="M28 22 L22 4 L38 16 Z M72 22 L78 4 L62 16 Z" fill="${light}"/>
    <path d="M14 100 L14 50 Q14 14 50 14 Q86 14 86 50 L86 100 Z" fill="${body}"/>
    <ellipse cx="36" cy="30" rx="10" ry="6" fill="${light}" opacity=".6"/>
    ${face}</svg>`;
}

// ---------------------------------------------------------------------------
// Stickers (20 to collect)
// ---------------------------------------------------------------------------
function star5(cx, cy, r, fill, stroke) {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    d += (i ? "L" : "M") + (cx + Math.cos(a) * rr).toFixed(1) + " " + (cy + Math.sin(a) * rr).toFixed(1);
  }
  return `<path d="${d}Z" fill="${fill}" stroke="${stroke || "none"}" stroke-width="3" stroke-linejoin="round"/>`;
}
function wrapSticker(inner, bg) {
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><circle cx="50" cy="50" r="47" fill="${bg}" stroke="#fff" stroke-width="5"/>${inner}</svg>`;
}
function cropSVG(svg, viewBox) { return svg.replace(/viewBox="[^"]*"/, `viewBox="${viewBox}"`); }

const STICKERS = [
  { name: "Gold Star", at: 3, draw: () => wrapSticker(star5(50, 52, 34, "#ffd36e", "#f2b84b"), "#fff6d6") },
  { name: "Strawberry Squishy", at: 6, draw: () => wrapSticker(`<g transform="translate(12 10) scale(.76)">${squishySVG(SQUISHY_KINDS[0], false).replace(/<\/?svg[^>]*>/g, "")}</g>`, "#ffe1ee") },
  { name: "Hana", at: 10, draw: () => wrapSticker(`<g transform="translate(4 2) scale(.77)">${idolSVG(STAR_HUNTERS[0], "awake", "s1")}</g>`, "#ffd1e8") },
  { name: "Kitty Squishy", at: 15, draw: () => wrapSticker(`<g transform="translate(12 10) scale(.76)">${squishySVG(SQUISHY_KINDS[1], false).replace(/<\/?svg[^>]*>/g, "")}</g>`, "#fff0f7") },
  { name: "Microphone", at: 20, draw: () => wrapSticker('<rect x="45" y="48" width="10" height="34" rx="5" fill="#6b4c9a"/><circle cx="50" cy="38" r="18" fill="#c9b0ff" stroke="#6b4c9a" stroke-width="4"/><path d="M38 34h24M38 42h24" stroke="#6b4c9a" stroke-width="3"/>', "#efe6ff") },
  { name: "Seri", at: 26, draw: () => wrapSticker(`<g transform="translate(4 2) scale(.77)">${idolSVG(STAR_HUNTERS[1], "awake", "s2")}</g>`, "#d6fff3") },
  { name: "Rainbow", at: 33, draw: () => wrapSticker(["#ff5fa2", "#ffd36e", "#7dffc4", "#8fd3ff", "#c79bff"].map((c, i) => `<path d="M${18 + i * 6} 66 A${32 - i * 6} ${32 - i * 6} 0 0 1 ${82 - i * 6} 66" stroke="${c}" stroke-width="6" fill="none"/>`).join("") + '<circle cx="22" cy="68" r="9" fill="#fff"/><circle cx="78" cy="68" r="9" fill="#fff"/>', "#e8f6ff") },
  { name: "Bunny Squishy", at: 40, draw: () => wrapSticker(`<g transform="translate(12 14) scale(.76)">${squishySVG(SQUISHY_KINDS[2], false).replace(/<\/?svg[^>]*>/g, "")}</g>`, "#f1e9ff") },
  { name: "Nari", at: 50, draw: () => wrapSticker(`<g transform="translate(4 2) scale(.77)">${idolSVG(STAR_HUNTERS[2], "awake", "s3")}</g>`, "#ece2ff") },
  { name: "Glow Stick", at: 60, draw: () => wrapSticker('<rect x="42" y="14" width="16" height="64" rx="8" fill="#ff8fc8" transform="rotate(20 50 50)"/><rect x="45" y="18" width="10" height="30" rx="5" fill="#fff" opacity=".8" transform="rotate(20 50 50)"/>', "#3b1d4a") },
  { name: "Unicorn", at: 72, draw: () => wrapSticker(`<g transform="translate(4 14) scale(.4)">${cropSVG(unicornSVG("awake"), "60 0 180 180").replace(/<svg[^>]*>|<\/svg>/g, "")}</g>`, "#fff0f7") },
  { name: "Grumble", at: 85, draw: () => wrapSticker(`<g transform="translate(14 12) scale(.72)">${grumbleSVG(270, false).replace(/<\/?svg[^>]*>/g, "")}</g>`, "#e7dcff") },
  { name: "Crown", at: 100, draw: () => wrapSticker('<path d="M20 70 L24 34 L38 50 L50 26 L62 50 L76 34 L80 70 Z" fill="#ffd36e" stroke="#f2b84b" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="58" r="6" fill="#ff5fa2"/><circle cx="32" cy="62" r="4" fill="#8fd3ff"/><circle cx="68" cy="62" r="4" fill="#7dffc4"/>', "#fff6d6") },
  { name: "Cloud Squishy", at: 120, draw: () => wrapSticker(`<g transform="translate(12 12) scale(.76)">${squishySVG(SQUISHY_KINDS[4], false).replace(/<\/?svg[^>]*>/g, "")}</g>`, "#e3f6ff") },
  { name: "Star Blade", at: 140, draw: () => wrapSticker('<rect x="46" y="34" width="8" height="54" rx="4" fill="#fff" stroke="#c9b0ff" stroke-width="2" transform="rotate(25 50 60)"/>' + star5(60, 28, 18, "#fff59d", "#fff"), "#2a1840") },
  { name: "Sleepy Moon", at: 165, draw: () => wrapSticker('<path d="M60 18a32 32 0 1 0 22 48A28 28 0 0 1 60 18Z" fill="#fff3b0"/><path d="M42 54 q6 5 12 0" stroke="#3b1d4a" stroke-width="3" fill="none" stroke-linecap="round"/>' + star5(76, 26, 7, "#fff"), "#2a1f5c") },
  { name: "Bun Squishy", at: 190, draw: () => wrapSticker(`<g transform="translate(12 14) scale(.76)">${squishySVG(SQUISHY_KINDS[3], false).replace(/<\/?svg[^>]*>/g, "")}</g>`, "#fff8e1") },
  { name: "Trophy", at: 220, draw: () => wrapSticker('<path d="M32 22h36v14a18 18 0 0 1-36 0Z" fill="#ffd36e" stroke="#f2b84b" stroke-width="3"/><path d="M32 28h-8q0 14 10 14M68 28h8q0 14-10 14" stroke="#f2b84b" stroke-width="3" fill="none"/><rect x="45" y="54" width="10" height="12" fill="#f2b84b"/><rect x="34" y="66" width="32" height="10" rx="3" fill="#c79bff"/>', "#fff6d6") },
  { name: "Star Hunters", at: 250, draw: () => wrapSticker(`<g transform="translate(6 18) scale(.3)">${starHuntersSVG("awake").replace(/<svg[^>]*>|<\/svg>/g, "")}</g>`, "#ffe1ee") },
  { name: "Superstar Heart", at: 300, draw: () => wrapSticker('<path d="M50 82 C14 58 18 26 36 24 C44 23 48 28 50 34 C52 28 56 23 64 24 C82 26 86 58 50 82Z" fill="#ff5fa2" stroke="#fff" stroke-width="3"/>' + star5(50, 48, 12, "#fff59d"), "#ffd1e8") },
];
