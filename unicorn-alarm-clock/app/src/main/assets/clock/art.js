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
