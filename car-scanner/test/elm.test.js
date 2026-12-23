const test = require('node:test');
const assert = require('node:assert');
const { Elm, parseMessages, parseCodes, decodeCode, PIDS } = require('../app/assets/elm.js');
const { DemoCar } = require('../app/assets/demo.js');

const connect = async () => {
  let elm; const car = new DemoCar((t) => elm.receive(t), 1);
  elm = new Elm(car); await elm.start(); return { elm, car };
};
const scripted = (replies) => { // replies: {command: text}
  let elm; const sent = [];
  elm = new Elm({ write(t) { sent.push(t); const r = replies[t.trim()]; if (r != null) setTimeout(() => elm.receive(r + '\r\r>'), 1); } });
  return { elm, sent };
};
const code = (c) => (e) => e.code === c;

test('full session with the pretend car', async () => {
  const { elm } = await connect();
  assert.equal(elm.version, 'ELM327V1.5');
  assert.equal(elm.protocol, 6);
  assert.deepEqual((await elm.readCodes(3)).map((c) => c.code), ['P0171', 'P0442']);
  assert.deepEqual((await elm.readCodes(7)).map((c) => c.code), ['P0128']);
  assert.deepEqual((await elm.readCodes(10)).map((c) => c.code), ['P0171']);
  assert.equal(await elm.readVin(), '1DEM0CAR000000000');
  assert.equal(await elm.readVoltage(), 14.1);
  assert.equal((await elm.readStatus()).light, true);
  const ff = await elm.readFreezeFrame();
  assert.equal(ff.code, 'P0171'); assert.equal(ff.readings[0].value, 2150);
  assert.ok(elm.livePids().length >= 15);
  for (const p of elm.livePids()) assert.ok(Number.isFinite(await elm.readPid(p)), p.name);
  await elm.clearCodes();
  assert.deepEqual(await elm.readCodes(3), []);
  assert.equal(await elm.readFreezeFrame(), null);
  assert.equal((await elm.readStatus()).light, false);
});
test('adapter check restores settings so reading still works', async () => {
  const { elm } = await connect();
  assert.ok((await elm.checkAdapter()).some((r) => !r.ok));
  assert.equal((await elm.readCodes(3)).length, 2);
});
test('code letters', () => {
  assert.equal(decodeCode(0x01, 0x71), 'P0171'); assert.equal(decodeCode(0x41, 0x23), 'C0123');
  assert.equal(decodeCode(0x9A, 0xBC), 'B1ABC'); assert.equal(decodeCode(0xC1, 0x00), 'U0100');
});
test('known formula values', () => {
  const v = (id, ...d) => PIDS.find((p) => p.id === id).f(d);
  assert.equal(v(0x0C, 0x1A, 0xF8), 1726); assert.equal(v(0x05, 0x7B), 83);
  assert.equal(v(0x06, 128), 0); assert.equal(v(0x10, 1, 0x90), 4); assert.equal(v(0x0E, 128), 0);
});
test('multi-piece codes from two computers, interleaved', () => {
  const m = parseMessages('7E8 10 0A 43 04 01 71 04 42\r7E9 04 43 01 07 00\r7E8 21 03 00 01 28 AA AA AA', 6);
  assert.deepEqual(parseCodes(m, 3, true).map((c) => c.ecu + c.code), ['7E9P0700', '7E8P0171', '7E8P0442', '7E8P0300', '7E8P0128']);
});
test('29-bit cars', () => {
  assert.deepEqual(parseCodes(parseMessages('18DAF110044301042 0'.replace(' ', ''), 7), 3, true)[0].code, 'P0420');
});
test('older non-CAN cars', () => {
  const m = parseMessages('486B10430171044200005C', 3);
  assert.deepEqual(parseCodes(m, 3, false).map((c) => c.code), ['P0171', 'P0442']);
});
test('missing pieces are an error, never a short list', () => {
  assert.throws(() => parseMessages('7E8100A430401710442', 6), code('DATA'));
  assert.throws(() => parseMessages('7E8100A430401710442\r7E822030001280000', 6), code('DATA'));
  assert.throws(() => parseMessages('7E8024300\r7E9100A430401710442', 6), code('DATA'));
});
test('no answer is not the same as no codes', () => {
  assert.throws(() => parseMessages('NO DATA', 6), code('NO_DATA'));
  assert.throws(() => parseCodes([{ ecu: '7E8', bytes: [0x7F, 3, 0x11] }], 3, true), code('NO_DATA'));
});
test('car refusing to clear is reported', async () => {
  const { elm } = scripted({ '04': '7E8037F0422AAAAAAAA' }); elm.protocol = 6;
  await assert.rejects(elm.clearCodes(), code('REFUSED'));
});
test('slow clear with a "please wait" answer works', async () => {
  const { elm } = scripted({ '04': '7E8037F0478AAAAAAAA\r7E80144AAAAAAAAAAAA' }); elm.protocol = 6;
  await elm.clearCodes();
});
test('ignition off gives a helpful error', async () => {
  const { elm } = scripted({ ATZ: 'ELM327 v1.5', ATE0: 'OK', ATL0: 'OK', ATS0: 'OK', ATH1: 'OK', ATSP0: 'OK', '0100': 'SEARCHING...\rUNABLE TO CONNECT' });
  await assert.rejects(elm.start(), code('NO_CAR'));
});
test('timeout cancels, then the next command works; disconnect rejects', async () => {
  const { elm, sent } = scripted({ ATRV: '12.4V' });
  await assert.rejects(elm.send('0100', 20), code('TIMEOUT'));
  assert.equal(sent[1], ' ');
  assert.equal(await elm.readVoltage(), 12.4);
  const p = elm.send('0101'); setTimeout(() => elm.close(), 5);
  await assert.rejects(p, code('CLOSED'));
});

test('fast RPM: uses the quick request, falls back when unsupported', async () => {
  const a = scripted({ '010C1': '7E804410C1AF8' }); a.elm.protocol = 6;
  assert.equal(await a.elm.readRpm(), 1726);
  const b = scripted({ '010C1': '?', '010C': '7E804410C1AF8' }); b.elm.protocol = 6;
  await b.elm.readRpm(); await b.elm.readRpm();
  assert.deepEqual(b.sent.map((s) => s.trim()), ['010C1', '010C', '010C']);
});
test('engine sound: silent when off, follows RPM, stays under the redline', () => {
  const { ENGINES, mapRpm } = require('../app/assets/sound.js');
  for (const e of Object.values(ENGINES)) {
    assert.equal(mapRpm(e, 0), 0); assert.equal(mapRpm(e, 700), e.idle); assert.equal(mapRpm(e, 9000), e.top);
    assert.ok(mapRpm(e, 3000) > mapRpm(e, 2000));
  }
});

test('pretend boost: nothing under 2,000 rpm, builds under load, dumps on lift', () => {
  const { BoostModel } = require('../app/assets/sound.js');
  const m = new BoostModel(); let t = 0;
  for (let r = 1000; r < 2000; r += 100) m.step(r, t += 0.1, 90);
  assert.equal(m.boost, 0);
  for (let r = 2000; r < 5500; r += 100) m.step(r, t += 0.1, 90);
  assert.ok(m.boost > 0.8); assert.ok(m.step(5450, t += 0.1, 8) > 0.8); assert.equal(m.boost, 0);
});
