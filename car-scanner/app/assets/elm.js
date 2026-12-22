// Talks to an ELM327-type adapter and decodes the car's answers.
// No screen code in here, so it can be tested without a phone or a car.
(function (root) {
  'use strict';

  class CarError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  // Adapter error text -> plain English. Order matters.
  const ADAPTER_ERRORS = [
    [/UNABLETOCONNECT/, 'NO_CAR', 'The adapter can\'t reach the car. Turn the ignition to ON and try again.'],
    [/BUSINIT:?\.*ERROR|BUSERROR|CANERROR|FBERROR/, 'BUS', 'The adapter had trouble talking to the car. Check it is pushed in fully and the ignition is ON.'],
    [/BUFFERFULL/, 'BUFFER', 'The car sent more than this adapter can handle.'],
    [/DATAERROR|<RXERROR|<DATAERROR/, 'DATA', 'The answer from the car was garbled.'],
    [/STOPPED/, 'STOPPED', 'The request was interrupted.'],
    [/LVRESET|LPALERT|ACTALERT|ERR\d\d/, 'RESET', 'The adapter reset itself. Check that it is pushed in fully.'],
    [/NODATA/, 'NO_DATA', 'The car did not answer that request.'],
    [/^\?$/, 'UNKNOWN', 'This adapter does not support that command.']
  ];

  const toBytes = (hex) => {
    const out = [];
    for (let i = 0; i + 1 < hex.length; i += 2) out.push(parseInt(hex.substr(i, 2), 16));
    return out;
  };
  const hex2 = (n) => n.toString(16).toUpperCase().padStart(2, '0');

  const cleanLines = (raw) => raw.replace(/\0/g, '').split(/[\r\n]+/)
    .map((l) => l.replace(/\s+/g, '').toUpperCase().replace(/^SEARCHING\.*/, '').replace(/^BUSINIT:?\.*OK/, ''))
    .filter(Boolean);

  // Turns raw adapter text (headers on) into [{ecu, bytes}], one per message.
  function parseMessages(raw, protocol) {
    const lines = cleanLines(raw);
    const messages = [];
    const partial = {};
    let error = null;
    for (const line of lines) {
      const known = ADAPTER_ERRORS.find(([re]) => re.test(line));
      if (known) { error = error || known; continue; }
      if (!/^[0-9A-F]+$/.test(line)) continue;
      if (protocol >= 6 && protocol <= 9) {
        const idLength = protocol === 6 || protocol === 8 ? 3 : 8;
        const ecu = line.slice(0, idLength);
        const frame = toBytes(line.slice(idLength));
        if (!frame.length) continue;
        const type = frame[0] >> 4;
        if (type === 0) {
          const length = frame[0] & 15;
          if (length && frame.length > length) messages.push({ ecu, bytes: frame.slice(1, 1 + length) });
        } else if (type === 1 && frame.length >= 8) {
          partial[ecu] = { length: ((frame[0] & 15) << 8) | frame[1], bytes: frame.slice(2), next: 1 };
        } else if (type === 2 && partial[ecu]) {
          const p = partial[ecu];
          if ((frame[0] & 15) !== p.next) { delete partial[ecu]; continue; } // lost a piece: never guess
          p.next = (p.next + 1) & 15;
          p.bytes.push(...frame.slice(1));
          if (p.bytes.length >= p.length) {
            messages.push({ ecu, bytes: p.bytes.slice(0, p.length) });
            delete partial[ecu];
          }
        }
      } else {
        const all = toBytes(line); // 3 header bytes, data, 1 checksum byte
        if (all.length >= 5) messages.push({ ecu: hex2(all[2]), bytes: all.slice(3, -1) });
      }
    }
    if (!messages.length) {
      if (error) throw new CarError(error[1], error[2]);
      if (Object.keys(partial).length || lines.length) throw new CarError('DATA', 'The answer from the car was incomplete.');
      throw new CarError('NO_DATA', 'The car did not answer that request.');
    }
    // Only part of the reply arrived: say so rather than show half the codes.
    if (Object.keys(partial).length || (error && error[1] !== 'NO_DATA')) {
      throw new CarError('DATA', 'Only part of the car\'s answer arrived. Try again.');
    }
    return messages;
  }

  const decodeCode = (a, b) => 'PCBU'[a >> 6] + ((a >> 4) & 3) + (a & 15).toString(16).toUpperCase() + hex2(b);

  function parseCodes(messages, service, isCan) {
    const found = [];
    let answered = false;
    for (const { ecu, bytes } of messages) {
      if (bytes[0] !== service + 0x40) continue;
      answered = true;
      const data = bytes.slice(isCan ? 2 : 1);
      for (let i = 0; i + 1 < data.length; i += 2) {
        if (!data[i] && !data[i + 1]) continue;
        const code = decodeCode(data[i], data[i + 1]);
        if (!found.some((f) => f.code === code && f.ecu === ecu)) found.push({ code, ecu });
      }
    }
    if (!answered) throw new CarError('NO_DATA', 'The car did not answer that request.');
    return found;
  }

  // Standard live readings. kind picks the unit conversion on screen.
  const P = (id, name, size, kind, f) => ({ id, name, size, kind, f });
  const pct = (d) => d[0] * 100 / 255;
  const trim = (d) => d[0] * 100 / 128 - 100;
  const temp = (d) => d[0] - 40;
  const word = (d) => d[0] * 256 + d[1];
  const PIDS = [
    P(0x0C, 'Engine speed', 2, 'rpm', (d) => word(d) / 4),
    P(0x0D, 'Vehicle speed', 1, 'speed', (d) => d[0]),
    P(0x05, 'Coolant temp', 1, 'temp', temp),
    P(0x04, 'Engine load', 1, 'percent', pct),
    P(0x11, 'Throttle position', 1, 'percent', pct),
    P(0x42, 'Computer voltage', 2, 'volts', (d) => word(d) / 1000),
    P(0x0F, 'Intake air temp', 1, 'temp', temp),
    P(0x06, 'Short fuel trim, bank 1', 1, 'percent', trim),
    P(0x07, 'Long fuel trim, bank 1', 1, 'percent', trim),
    P(0x08, 'Short fuel trim, bank 2', 1, 'percent', trim),
    P(0x09, 'Long fuel trim, bank 2', 1, 'percent', trim),
    P(0x0B, 'Intake manifold pressure', 1, 'pressure', (d) => d[0]),
    P(0x10, 'Air flow (MAF)', 2, 'flow', (d) => word(d) / 100),
    P(0x0E, 'Ignition timing', 1, 'degrees', (d) => d[0] / 2 - 64),
    P(0x0A, 'Fuel pressure', 1, 'pressure', (d) => d[0] * 3),
    P(0x23, 'Fuel rail pressure', 2, 'pressure', (d) => word(d) * 10),
    P(0x14, 'O2 sensor, bank 1 #1', 2, 'volts', (d) => d[0] / 200),
    P(0x15, 'O2 sensor, bank 1 #2', 2, 'volts', (d) => d[0] / 200),
    P(0x2F, 'Fuel level', 1, 'percent', pct),
    P(0x33, 'Outside air pressure', 1, 'pressure', (d) => d[0]),
    P(0x46, 'Outside air temp', 1, 'temp', temp),
    P(0x5C, 'Engine oil temp', 1, 'temp', temp),
    P(0x3C, 'Catalyst temp, bank 1', 2, 'temp', (d) => word(d) / 10 - 40),
    P(0x2C, 'EGR commanded', 1, 'percent', pct),
    P(0x2E, 'EVAP purge commanded', 1, 'percent', pct),
    P(0x49, 'Gas pedal position', 1, 'percent', pct),
    P(0x5E, 'Fuel use', 2, 'fuelrate', (d) => word(d) / 20),
    P(0x1F, 'Run time since start', 2, 'seconds', word),
    P(0x21, 'Distance with light on', 2, 'distance', word),
    P(0x31, 'Distance since codes cleared', 2, 'distance', word)
  ];

  class Elm {
    // transport.write(text) sends to the adapter; call receive() with what comes back.
    constructor(transport, log) {
      this.transport = transport;
      this.log = log || (() => {});
      this.buffer = '';
      this.waiting = null;
      this.chain = Promise.resolve();
      this.protocol = 0;
      this.closed = false;
    }

    receive(text) {
      this.buffer += text;
      const end = this.buffer.indexOf('>');
      if (end < 0) return;
      const reply = this.buffer.slice(0, end);
      this.buffer = this.buffer.slice(end + 1);
      if (this.waiting) this.waiting.resolve(reply);
    }

    close(reason) {
      this.closed = true;
      if (this.waiting) this.waiting.reject(new CarError('CLOSED', reason || 'The adapter disconnected.'));
    }

    _exchange(text, timeout) {
      return new Promise((resolve, reject) => {
        const finish = (fn) => (value) => { clearTimeout(timer); this.waiting = null; fn(value); };
        const timer = setTimeout(() => this.waiting.reject(
          new CarError('TIMEOUT', 'The adapter stopped answering. Unplug it, plug it back in and reconnect.')), timeout);
        this.waiting = { resolve: finish(resolve), reject: finish(reject) };
        this.buffer = '';
        this.transport.write(text);
      });
    }

    // One command at a time; the adapter can't handle more.
    send(command, timeout = 6000) {
      const run = async () => {
        if (this.closed) throw new CarError('CLOSED', 'The adapter is not connected.');
        this.log('>', command);
        try {
          const reply = await this._exchange(command + '\r', timeout);
          this.log('<', cleanLines(reply).join(' | ') || '(empty)');
          return reply;
        } catch (e) {
          this.log('!', e.message);
          // A space cancels whatever is running, so a late answer can't be
          // mistaken for the answer to the next question.
          if (e.code === 'TIMEOUT' && !this.closed) await this._exchange(' ', 1000).catch(() => {});
          throw e;
        }
      };
      const result = this.chain.then(run);
      this.chain = result.catch(() => {});
      return result;
    }

    get isCan() { return this.protocol >= 6 && this.protocol <= 9; }

    async start() {
      this.version = cleanLines(await this.send('ATZ', 8000)).filter((l) => l !== 'ATZ').pop() || 'Unknown adapter';
      await this.send('ATE0');
      for (const c of ['ATL0', 'ATS0', 'ATH1', 'ATSP0']) {
        if (!/OK/.test(await this.send(c))) throw new CarError('ADAPTER', 'This adapter refused a basic setup command (' + c + ').');
      }
      const first = await this.send('0100', 25000); // makes the adapter find the car's protocol
      const bad = ADAPTER_ERRORS.find(([re]) => cleanLines(first).some((l) => re.test(l)));
      if (bad) throw new CarError(bad[1] === 'NO_DATA' ? 'NO_CAR' : bad[1], bad[1] === 'NO_DATA' ? ADAPTER_ERRORS[0][2] : bad[2]);
      const number = cleanLines(await this.send('ATDPN')).pop() || '';
      this.protocol = parseInt(number.replace(/^A(?=.)/, ''), 16) || 0;
      if (this.protocol < 1 || this.protocol > 9) throw new CarError('PROTOCOL', 'This car uses a connection type the app does not support yet.');
      this.supported = await this.readSupported();
    }

    async request(command, timeout) {
      return parseMessages(await this.send(command, timeout), this.protocol);
    }

    async readSupported() {
      const ids = new Set();
      for (let base = 0; base <= 0x60; base += 0x20) {
        let messages;
        try { messages = await this.request('01' + hex2(base)); } catch (e) {
          if (base === 0 || e.code === 'CLOSED' || e.code === 'TIMEOUT') throw e;
          break;
        }
        for (const { bytes } of messages) {
          if (bytes[0] !== 0x41 || bytes[1] !== base) continue;
          for (let i = 0; i < 32; i++) if (bytes[2 + (i >> 3)] & (0x80 >> (i & 7))) ids.add(base + i + 1);
        }
        if (!ids.has(base + 0x20)) break;
      }
      return ids;
    }

    livePids() { return PIDS.filter((p) => this.supported.has(p.id)); }

    async readPid(pid) {
      const messages = await this.request('01' + hex2(pid.id));
      const m = messages.find(({ bytes }) => bytes[0] === 0x41 && bytes[1] === pid.id && bytes.length >= 2 + pid.size);
      if (!m) throw new CarError('DATA', 'Unexpected answer.');
      return pid.f(m.bytes.slice(2));
    }

    // RPM on its own, as fast as possible. The trailing 1 tells the adapter to stop
    // waiting after one answer; adapters that don't know it get the plain request.
    async readRpm() {
      if (this.quick !== false) {
        try {
          const m = (await this.request('010C1')).find(({ bytes }) => bytes[0] === 0x41 && bytes[1] === 0x0C && bytes.length >= 4);
          if (m) { this.quick = true; return (m.bytes[2] * 256 + m.bytes[3]) / 4; }
        } catch (e) { if (this.quick || e.code === 'CLOSED' || e.code === 'TIMEOUT') throw e; }
        this.quick = false;
      }
      return this.readPid(PIDS[0]);
    }

    // service 3 = stored, 7 = pending, 0x0A = permanent
    async readCodes(service) {
      return parseCodes(await this.request(hex2(service), 10000), service, this.isCan);
    }

    async readStatus() {
      const messages = (await this.request('0101')).filter(({ bytes }) => bytes[0] === 0x41 && bytes[1] === 1 && bytes.length >= 6);
      if (!messages.length) throw new CarError('DATA', 'Unexpected answer.');
      const d = messages[0].bytes.slice(2);
      const diesel = !!(d[1] & 8);
      const tests = [];
      const add = (name, has, notDone) => { if (has) tests.push({ name, ready: !notDone }); };
      ['Misfire', 'Fuel system', 'Components'].forEach((n, i) => add(n, d[1] & (1 << i), d[1] & (16 << i)));
      const names = diesel
        ? ['NMHC catalyst', 'NOx/SCR', null, 'Boost pressure', null, 'Exhaust gas sensor', 'Particulate filter', 'EGR/VVT']
        : ['Catalyst', 'Heated catalyst', 'EVAP system', 'Secondary air', null, 'O2 sensors', 'O2 sensor heaters', 'EGR/VVT'];
      names.forEach((n, i) => n && add(n, d[2] & (1 << i), d[3] & (1 << i)));
      return { light: messages.some(({ bytes }) => bytes[2] & 0x80), tests };
    }

    async readVin() {
      const messages = (await this.request('0902', 10000)).filter(({ bytes }) => bytes[0] === 0x49 && bytes[1] === 2);
      if (!messages.length) throw new CarError('DATA', 'Unexpected answer.');
      const ecu = messages[0].ecu;
      const chars = messages.filter((m) => m.ecu === ecu).flatMap((m) => m.bytes.slice(3)).filter((b) => b > 0x20);
      const vin = String.fromCharCode(...chars);
      if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) throw new CarError('DATA', 'The VIN came back incomplete.');
      return vin;
    }

    async readVoltage() {
      const m = /(\d+\.\d+)V?/.exec(cleanLines(await this.send('ATRV')).join(''));
      return m ? parseFloat(m[1]) : null;
    }

    // The readings the car saved at the moment a code was set.
    async readFreezeFrame() {
      const get = async (id, size) => {
        const m = (await this.request('02' + hex2(id) + '00'))
          .find(({ bytes }) => bytes[0] === 0x42 && bytes[1] === id && bytes.length >= 3 + size);
        return m ? m.bytes.slice(3) : null;
      };
      const optional = async (id, size) => {
        try { return await get(id, size); } catch (e) {
          if (e.code === 'CLOSED' || e.code === 'TIMEOUT') throw e;
          return null;
        }
      };
      const code = await optional(2, 2);
      if (!code || (!code[0] && !code[1])) return null;
      const readings = [];
      for (const id of [0x0C, 0x0D, 0x05, 0x04, 0x06, 0x07, 0x0B, 0x11]) {
        const pid = PIDS.find((p) => p.id === id);
        if (!this.supported.has(id)) continue;
        const d = await optional(id, pid.size);
        if (d) readings.push({ pid, value: pid.f(d) });
      }
      return { code: decodeCode(code[0], code[1]), readings };
    }

    // Every computer that answers must say yes, or we report a refusal.
    async clearCodes() {
      const messages = await this.request('04', 15000);
      const yes = new Set(messages.filter(({ bytes }) => bytes[0] === 0x44).map((m) => m.ecu));
      const no = messages.filter((m) => m.bytes[0] === 0x7F && m.bytes[2] !== 0x78 && !yes.has(m.ecu));
      if (no.length || !yes.size) {
        throw new CarError('REFUSED', 'The car refused to clear ' + (yes.size ? 'some of ' : '') + 'the codes. Turn the engine off, leave the ignition ON and try again.');
      }
    }

    // Asks only the adapter, never the car: which advanced commands does it know?
    async checkAdapter() {
      const checks = [
        ['ATAL', 'Long messages'],
        ['ATCRA7E8', 'Listen to one computer'],
        ['ATFCSH7E0', 'Custom flow control, step 1'],
        ['ATFCSD300000', 'Custom flow control, step 2'],
        ['ATFCSM1', 'Custom flow control, step 3'],
        ['ATST32', 'Adjustable wait time']
      ];
      const results = [];
      try {
        for (const [command, name] of checks) results.push({ name, ok: /OK/.test(await this.send(command)) });
        results.push({ name: 'Extended STN commands', ok: /STN/i.test(await this.send('STI')) });
      } finally {
        if (!this.closed) { // put the adapter back to normal
          await this.send('ATD');
          for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATSP' + this.protocol.toString(16).toUpperCase()]) await this.send(c);
        }
      }
      return results;
    }
  }

  const api = { Elm, CarError, PIDS, parseMessages, parseCodes, decodeCode, hex2 };
  if (typeof module !== 'undefined') module.exports = api; else root.Car = api;
})(this);
