// A pretend car + adapter. Answers with the same raw text a real one sends,
// so practice mode runs through exactly the same code as a real connection.
(function (root) {
  'use strict';
  const h = (n) => Math.max(0, Math.round(n)).toString(16).toUpperCase().padStart(2, '0');
  const w = (n) => h(Math.round(n) >> 8) + h(Math.round(n) & 255);

  class DemoCar {
    constructor(receive, delay = 25) {
      this.receive = receive; this.delay = delay; this.t0 = Date.now(); this.cleared = false; this.echo = true;
      this.gas = 0; this.driving = false; this.kmh = 0; this.gear = 0; this.shiftUntil = 0; this.rpm = 820; this.at = Date.now();
    }
    // Revs climb while the pretend pedal is held and fall when it's let go.
    revs() {
      const now = Date.now(), dt = (now - this.at) / 1000; this.at = now;
      if (this.driving || this.kmh > 6) { // pretend drive through the gears
        const ratio = [125, 78, 54, 41, 32], shifting = now < this.shiftUntil;
        this.kmh = Math.max(0, Math.min(210, this.kmh + dt * (this.driving && !shifting ? 26 / (1 + this.gear * 0.55) : this.driving ? -2 : -14)));
        if (this.driving && !shifting && this.kmh * ratio[this.gear] > 6700 && this.gear < 4) { this.gear++; this.shiftUntil = now + 350; }
        while (!this.driving && this.gear && this.kmh * ratio[this.gear] < 1500) this.gear--;
        const want = Math.max(this.driving ? 2400 : 900, this.kmh * ratio[this.gear]);
        this.rpm += (want - this.rpm) * (1 - Math.exp(-dt / 0.12));
        return this.rpm;
      }
      this.kmh = 0; this.gear = 0;
      const goal = this.gas || 820; // gas = target rpm while a button is held
      this.rpm += (goal - this.rpm) * (1 - Math.exp(-dt / (this.gas ? 1.1 : 0.8)));
      return this.rpm + 12 * Math.sin(now / 300);
    }
    map() { // manifold pressure in kPa; the pretend car has a real turbo
      const l = this.load();
      return l > 80 ? 98 + 100 * Math.max(0, Math.min(1, (this.rpm - 2600) / 2200)) : l > 25 ? 45 : l > 10 ? 34 : 24;
    }
    load() { // percent: high while pulling, low while coasting
      if (this.driving) return Date.now() < this.shiftUntil ? 5 : 88;
      if (this.gas) return this.gas - this.rpm > 200 ? 85 : 30;
      return this.rpm > 1100 ? 8 : 22;
    }
    write(text) {
      const cmd = text.trim().toUpperCase();
      if (!cmd) return;
      const out = (this.echo ? cmd + '\r' : '') + this.answer(cmd) + '\r\r>';
      setTimeout(() => { // arrive in pieces, like Bluetooth does
        for (let i = 0; i < out.length; i += 20) this.receive(out.slice(i, i + 20));
      }, this.delay);
    }
    answer(c) {
      if (c === '010C1') c = '010C';
      const t = (Date.now() - this.t0) / 1000;
      if (c === 'ATZ') return '\rELM327 v1.5';
      if (c === 'ATE0') { this.echo = false; return 'OK'; }
      if (c === 'ATD') { this.echo = true; return 'OK'; }
      if (c === 'ATDPN') return 'A6';
      if (c === 'ATRV') return '14.1V';
      if (/^ATFC/.test(c) || c === 'STI') return '?';
      if (/^AT/.test(c)) return 'OK';
      const one = (d) => '7E8' + h(d.length / 2) + d.padEnd(14, 'A');
      const live = {
        '0C': w(this.revs() * 4), '0D': h(this.kmh), '05': h(131 + 4 * Math.sin(t / 9)),
        '04': h(this.load() * 2.55), '11': h(this.driving ? 215 : 38), '42': w(14100 + 60 * Math.sin(t)), '0F': h(71),
        '06': h(140 + 5 * Math.sin(t * 1.4)), '07': h(151), '0B': h(this.map()), '10': w(this.rpm * this.load() / 44),
        '0E': h(150 + 6 * Math.sin(t)), '14': h(90 + 70 * Math.sin(t * 3)) + 'FF', '15': h(130) + 'FF',
        '2F': h(158), '33': h(100), '46': h(66), '1F': w(t + 300)
      };
      if (c === '0100' || c === '0120' || c === '0140') {
        const base = parseInt(c.slice(2), 16);
        let bits = 0n;
        for (const id of [...Object.keys(live), '01', '20', '40']) {
          const n = parseInt(id, 16) - base;
          if (n >= 1 && n <= 32) bits |= 1n << BigInt(32 - n);
        }
        return (base ? '' : 'SEARCHING...\r') + one('41' + c.slice(2) + bits.toString(16).toUpperCase().padStart(8, '0'));
      }
      if (c === '0101') return one('4101' + (this.cleared ? '00' : '82') + '07' + 'E5' + (this.cleared ? 'E5' : '04'));
      if (c.startsWith('01') && live[c.slice(2)]) return one('41' + c.slice(2) + live[c.slice(2)]);
      if (c === '020200') return this.cleared ? one('4202000000') : one('4202000171');
      const frozen = { '0C': w(2150 * 4), '0D': h(72), '05': h(130), '04': h(110), '06': h(158), '07': h(153), '0B': h(55), '11': h(61) };
      if (/^02..00$/.test(c) && frozen[c.slice(2, 4)] && !this.cleared) return one('42' + c.slice(2, 4) + '00' + frozen[c.slice(2, 4)]);
      if (c === '03') return this.cleared ? one('4300') : one('430201710442') + '\r7E9024300AAAAAAAAAA';
      if (c === '07') return this.cleared ? one('4700') : one('47010128');
      if (c === '0A') return this.cleared ? one('4A00') : one('4A010171');
      if (c === '04') { this.cleared = true; return one('44'); }
      if (c === '0902') { // 17-character practice VIN split over three pieces
        const d = '490201' + [...'1DEM0CAR000000000'].map((x) => h(x.charCodeAt(0))).join('');
        return '7E81014' + d.slice(0, 12) + '\r7E821' + d.slice(12, 26) + '\r7E822' + d.slice(26, 40);
      }
      return 'NO DATA';
    }
  }
  if (typeof module !== 'undefined') module.exports = { DemoCar }; else root.DemoCar = DemoCar;
})(this);
