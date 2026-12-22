// The analog dashboard: round dials with needles, in the style of Japanese sports cars.
// Everything is drawn as shapes, so it scales to any phone or car stereo.
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const el = (parent, tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    parent.appendChild(n); return n;
  };
  const SWEEP = 270, polar = (deg, r) => [r * Math.sin(deg * Math.PI / 180), -r * Math.cos(deg * Math.PI / 180)];
  const arc = (from, to, r) => {
    const [x1, y1] = polar(from, r), [x2, y2] = polar(to, r);
    return 'M' + x1 + ',' + y1 + ' A' + r + ',' + r + ' 0 ' + (to - from > 180 ? 1 : 0) + ' 1 ' + x2 + ',' + y2;
  };

  // One dial. scale = {lo, hi, step (numbered marks), minor (marks between), hot, low, show(v)}
  class Dial {
    constructor(parent, x, y, r, scale, jp, en) {
      this.scale = scale; this.value = null; this.at = scale.lo; this.big = r > 100;
      const big = r > 100, g = this.g = el(parent, 'g', { transform: 'translate(' + x + ' ' + y + ')' });
      el(g, 'circle', { r, fill: 'url(#rim)' });
      this.face = el(g, 'circle', { r: r * 0.945, class: 'face' });
      const zone = (a, b) => el(g, 'path', { d: arc(this.angle(a), this.angle(b), r * 0.87), class: 'zone', 'stroke-width': r * 0.07 });
      if (scale.hot != null && scale.hot < scale.hi) zone(scale.hot, scale.hi);
      if (scale.low != null && scale.low > scale.lo) zone(scale.lo, scale.low);
      const marks = Math.round((scale.hi - scale.lo) / scale.step), total = marks * scale.minor;
      for (let i = 0; i <= total; i++) {
        const major = i % scale.minor === 0, v = scale.lo + i * scale.step / scale.minor, a = this.angle(v);
        const [x1, y1] = polar(a, r * 0.905), [x2, y2] = polar(a, r * (major ? 0.775 : 0.845));
        el(g, 'line', { x1, y1, x2, y2, class: major ? 'tick major' : 'tick', 'stroke-width': Math.max(1, r * (major ? 0.022 : 0.009)) });
        if (major) {
          const [tx, ty] = polar(a, r * (big ? 0.64 : 0.58)), size = r * (big ? 0.15 : 0.2);
          el(g, 'text', { x: tx, y: ty + size * 0.36, 'font-size': size, class: 'num' + (scale.hot != null && v >= scale.hot ? ' hot' : '') }, (scale.show || String)(Math.round(v * 100) / 100));
        }
      }
      const s = big ? r * 0.095 : r * 0.17;
      el(g, 'text', { y: big ? -r * 0.3 : -r * 0.2, 'font-size': s * 1.15, class: 'jp' }, jp);
      if (big) el(g, 'text', { y: -r * 0.19, 'font-size': s * 0.85, class: 'tiny' }, en);
      this.read = el(g, 'text', { y: r * (big ? 0.5 : 0.76), 'font-size': r * (big ? 0.21 : 0.23), class: 'read' }, '–');
      this.unit = el(g, 'text', { y: r * 0.63, 'font-size': r * 0.085, class: 'tiny' }, '');
      this.needle = el(g, 'g', {});
      const w = r * 0.028;
      el(this.needle, 'polygon', { points: [[-w, r * 0.2], [w, r * 0.2], [w * 0.4, -r * 0.84], [-w * 0.4, -r * 0.84]].map((p) => p.join(',')).join(' '), class: 'needle' });
      el(g, 'circle', { r: r * 0.105, fill: 'url(#hub)', class: 'hub' });
      this.draw();
    }
    angle(v) { const s = this.scale; return -SWEEP / 2 + SWEEP * Math.max(0, Math.min(1, (v - s.lo) / (s.hi - s.lo))); }
    set(v, text, unit) {
      this.value = v; this.read.textContent = v == null ? '–' : this.big ? text : text + (unit[0] === '°' || unit === '%' ? '' : ' ') + unit; if (unit != null && this.big) this.unit.textContent = unit;
      const s = this.scale, bad = v != null && ((s.hot != null && v >= s.hot) || (s.low != null && v <= s.low));
      this.face.setAttribute('class', bad && s.alarm ? 'face bad' : 'face');
    }
    glide(dt, speed) {
      const goal = this.value == null ? Math.min(Math.max(0, this.scale.lo), this.scale.hi) : this.value;
      this.at += (goal - this.at) * (1 - Math.exp(-dt / speed)); this.draw();
    }
    draw() {
      const a = this.angle(this.at).toFixed(1);
      if (a !== this.drawn) { this.drawn = a; this.needle.setAttribute('transform', 'rotate(' + a + ')'); }
    }
  }

  // Small dials in order of usefulness; the first four the car supports are shown.
  // us / si = scales in the units on screen.
  const pct = { lo: 0, hi: 100, step: 50, minor: 5 };
  const SMALL = [
    { id: 0x05, jp: '水温', en: 'WATER', kind: 'temp', us: { lo: 100, hi: 280, step: 60, minor: 3, hot: 230, alarm: true }, si: { lo: 40, hi: 140, step: 50, minor: 5, hot: 110, alarm: true } },
    { id: 'volts', jp: '電圧', en: 'BATTERY', kind: 'volts', us: { lo: 8, hi: 16, step: 2, minor: 2, low: 12, alarm: true } },
    { id: 0x5C, jp: '油温', en: 'OIL', kind: 'temp', us: { lo: 100, hi: 300, step: 50, minor: 2, hot: 265, alarm: true }, si: { lo: 40, hi: 160, step: 40, minor: 4, hot: 130, alarm: true } },
    { id: 0x2F, jp: '燃料', en: 'FUEL', kind: 'percent', us: { lo: 0, hi: 100, step: 50, minor: 4, low: 10, alarm: true, show: (v) => ({ 0: 'E', 50: '½', 100: 'F' }[v]) } },
    { id: 0x0F, jp: '吸気温', en: 'INTAKE', kind: 'temp', us: { lo: 0, hi: 200, step: 50, minor: 5 }, si: { lo: -20, hi: 100, step: 40, minor: 4 } },
    { id: 0x11, jp: 'アクセル', en: 'THROTTLE', kind: 'percent', us: pct },
    { id: 0x04, jp: '負荷', en: 'LOAD', kind: 'percent', us: pct },
    { id: 0x46, jp: '外気温', en: 'OUTSIDE', kind: 'temp', us: { lo: -20, hi: 140, step: 40, minor: 4 }, si: { lo: -30, hi: 60, step: 30, minor: 3 } }
  ];

  class Dash {
    constructor(svg, convert) { this.svg = svg; this.convert = convert; this.redline = 6500; this.has = () => true; this.reset(); this.build(); }
    reset() { this.peakRpm = 0; this.peakPsi = null; this.last = {}; }

    build() {
      const wide = this.wide = window.innerWidth > window.innerHeight, svg = this.svg, l = this.last;
      const metric = this.convert('temp', 0)[1] === '°C';
      svg.textContent = ''; svg.setAttribute('viewBox', wide ? '0 0 1000 452' : '0 0 500 772');
      const defs = el(svg, 'defs', {});
      const grad = (id, tag, attrs, stops) => { const g = el(defs, tag, Object.assign({ id }, attrs)); stops.forEach(([offset, color]) => el(g, 'stop', { offset, 'stop-color': color })); };
      grad('rim', 'linearGradient', { x1: 0, y1: 0, x2: 0.4, y2: 1 }, [[0, '#d9dde0'], [0.3, '#5b6167'], [0.65, '#24272a'], [1, '#8d9499']]);
      grad('hub', 'radialGradient', { cx: 0.4, cy: 0.35, r: 0.8 }, [[0, '#4a4f54'], [1, '#0b0c0d']]);

      const max = Math.max(8, Math.ceil(this.redline / 1000) + 1), kmax = max * 1000;
      this.tach = new Dial(svg, wide ? 500 : 250, wide ? 226 : 208, wide ? 222 : 204, { lo: 0, hi: kmax, step: 1000, minor: 5, hot: this.redline, show: (v) => String(v / 1000) }, '回転', '×1000 r/min');
      this.speedo = new Dial(svg, wide ? 142 : 124, wide ? 146 : 536, wide ? 140 : 119, metric ? { lo: 0, hi: 240, step: 40, minor: 4 } : { lo: 0, hi: 160, step: 20, minor: 4 }, '速度', 'SPEED');
      const holder = el(svg, 'g', { id: 'dash-boost' });
      this.booster = new Dial(holder, wide ? 858 : 376, wide ? 146 : 536, wide ? 140 : 119, metric ? { lo: -1, hi: 2, step: 0.5, minor: 5 } : { lo: -15, hi: 25, step: 5, minor: 5 }, '過給圧', 'BOOST');
      this.boostKind = el(this.booster.g, 'text', { y: wide ? 106 : 90, 'font-size': 11, class: 'tiny' }, '');

      const spots = wide ? [[70, 376], [212, 376], [788, 376], [930, 376]] : [[65, 710], [188, 710], [312, 710], [435, 710]];
      this.small = SMALL.filter((s) => this.has(s.id)).slice(0, 4).map((spec, i) => {
        const dial = new Dial(svg, spots[i][0], spots[i][1], wide ? 68 : 58, (metric && spec.si) || spec.us, spec.jp, spec.en);
        return { spec, dial };
      });

      // inside the tach: shift lights, check engine, best values so far
      const g = this.tach.g, r = wide ? 222 : 204;
      this.lights = [-2, -1, 0, 1, 2].map((i) => el(g, 'circle', { cx: i * 19, cy: -r * 0.475, r: 6.5, class: 'light' }));
      this.mil = el(g, 'text', { y: r * 0.27, 'font-size': 13, class: 'mil' }, 'CHECK ENGINE');
      this.peak = el(g, 'text', { y: r * 0.76, 'font-size': 12, class: 'tiny' }, '');

      this.rpm(l.rpm); this.speed(l.speed); this.boost(l.psi, l.sim, l.canSwitch); this.warn(l.light); this.values(l.values || {});
      this.dials = [this.tach, this.speedo, this.booster].concat(this.small.map((s) => s.dial));
      for (const d of this.dials) d.glide(9, 0.01); // start at the right place after a redraw
    }

    needs() { return this.small.map((c) => c.spec.id); }
    rpm(v) {
      this.last.rpm = v;
      this.tach.set(v, String(Math.round(v / 10) * 10), 'rpm');
      if (v > this.peakRpm) { this.peakRpm = v; this.peaks(); }
    }
    peaks() {
      this.peak.textContent = this.peakRpm ? 'PEAK ' + Math.round(this.peakRpm / 10) * 10 + (this.peakPsi > 0 ? ' · ' + this.convert('boost', this.peakPsi).join(' ') : '') : '';
    }
    speed(kmh) { this.last.speed = kmh; this.put(this.speedo, 'speed', kmh); }
    put(dial, kind, v) {
      if (v == null) { dial.set(null); return; }
      const [text, unit] = this.convert(kind, v); dial.set(Number(text), text, unit);
    }
    boost(psi, sim, canSwitch) {
      Object.assign(this.last, { psi, sim, canSwitch });
      if (psi != null && !(psi <= this.peakPsi)) this.peakPsi = psi;
      this.put(this.booster, 'boost', psi);
      this.boostKind.textContent = sim ? 'SIMULATED' : 'REAL'; this.boostKind.setAttribute('class', sim ? 'tiny sim' : 'tiny');
      this.peaks();
    }
    warn(light) { this.last.light = light; this.mil.setAttribute('class', light ? 'mil on' : 'mil'); }
    values(all) { this.last.values = all; for (const { spec, dial } of this.small) this.put(dial, spec.kind, all[spec.id] == null ? null : spec.id === 'volts' ? Math.round(all[spec.id] * 10) / 10 : all[spec.id]); }

    // Called every screen refresh: needles glide between readings.
    frame(dt) {
      this.dials.forEach((d, i) => d.glide(dt, i === 0 ? 0.07 : i === 1 ? 0.18 : i === 2 ? 0.1 : 0.4));
      const now = this.tach.at, over = now >= this.redline, flash = over && Math.floor(performance.now() / 70) % 2 === 0;
      const near = Math.max(0, Math.min(5, Math.ceil((now - this.redline + 1500) / 300))), key = near + '/' + over + flash;
      if (key === this.lit) return;
      this.lit = key;
      this.lights.forEach((n, i) => n.setAttribute('class', 'light' + (over ? (flash ? ' on hot' : '') : i < near ? ' on' : '')));
    }
  }
  root.Dash = Dash;
})(this);
