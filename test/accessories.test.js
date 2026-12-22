const test = require('node:test');
const assert = require('node:assert');
const { PentairPumpAccessory } = require('../dist/accessories/pumpAccessory.js');
const { PentairLightAccessory } = require('../dist/accessories/lightAccessory.js');

class HapStatusError extends Error {
  constructor(status) { super(`hap ${status}`); this.status = status; }
}

// Minimal fakes: capture onSet handlers and updateCharacteristic calls.
function build(Cls, sendCommand) {
  const updates = [];
  const handlers = new Map();
  const char = (name) => ({
    setProps() { return this; },
    onGet() { return this; },
    onSet(fn) { handlers.set(String(name), fn); return this; },
  });
  const service = {
    getCharacteristic: (c) => char(c),
    updateCharacteristic: (c, v) => { updates.push([String(c), v]); return service; },
  };
  const Characteristic = new Proxy({}, {
    get: (_, k) => k === 'Active' ? Object.assign(new String('Active'), { ACTIVE: 1, INACTIVE: 0 }) : String(k),
  });
  const platform = {
    log: { info() {}, warn() {}, error() {} },
    hapApi: { hap: {
      Service: new Proxy({}, { get: (_, k) => String(k) }),
      Characteristic,
      HapStatusError,
      HAPStatus: { SERVICE_COMMUNICATION_FAILURE: -70402 },
    } },
  };
  const info = { setCharacteristic() { return info; } };
  const accessory = { getService: (s) => (s === 'AccessoryInformation' ? info : service), addService: () => service };
  const api = { sendCommand, getDeviceStatus: () => new Promise(() => {}) };
  const acc = new Cls(platform, accessory, api, { deviceId: 'dev1', name: 'x' });
  clearInterval(acc.pollHandle);
  return { acc, handlers, updates };
}

const fail = async () => { throw new Error('cloud down'); };

test('pump active set rejects with comm failure and reverts HomeKit', async () => {
  const { handlers, updates } = build(PentairPumpAccessory, fail);
  await assert.rejects(handlers.get('Active')(1), (e) => e.status === -70402);
  assert.deepStrictEqual(updates.find(([c]) => c === 'Active'), ['Active', 0]);
});

test('pump speed set rejects with comm failure', async () => {
  const { handlers, updates } = build(PentairPumpAccessory, fail);
  await assert.rejects(handlers.get('RotationSpeed')(60), (e) => e.status === -70402);
  assert.deepStrictEqual(updates.find(([c]) => c === 'Active'), ['Active', 0]);
  assert.deepStrictEqual(updates.find(([c]) => c === 'RotationSpeed'), ['RotationSpeed', 0]);
});

test('light on set rejects with comm failure and reverts HomeKit', async () => {
  const { handlers, updates } = build(PentairLightAccessory, fail);
  await assert.rejects(handlers.get('On')(true), (e) => e.status === -70402);
  assert.deepStrictEqual(updates.find(([c]) => c === 'On'), ['On', false]);
});

test('successful set does not throw', async () => {
  const { handlers } = build(PentairLightAccessory, async () => {});
  await handlers.get('On')(true);
});

test('light success then failure reverts to the last successful value', async () => {
  let n = 0;
  const { handlers, updates } = build(PentairLightAccessory, async () => { if (n++) throw new Error('cloud down'); });
  await handlers.get('On')(true);
  await assert.rejects(handlers.get('On')(false), (e) => e.status === -70402);
  assert.deepStrictEqual(updates.find(([c]) => c === 'On'), ['On', true]);
});
