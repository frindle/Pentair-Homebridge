const test = require('node:test');
const assert = require('node:assert');
const { toLine } = require('../dist/influx.js');

test('numeric fields become floats; text, null, boolean and empty fields are skipped', () => {
  const line = toLine('pentair_pump', 'PNR08 A,B', { s14: '3', s16: 2400, s17: '12.5', d1: 'on', d2: null, d3: true, d4: '' }, 1000);
  assert.strictEqual(line, 'pentair_pump,device=PNR08\\ A\\,B s14=3,s16=2400,s17=12.5 1000');
});

test('no numeric field gives no point', () => {
  assert.strictEqual(toLine('pentair_pump', 'x', { d1: 'on' }, 1), null);
});
