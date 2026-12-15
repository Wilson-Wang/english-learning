const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const reader = fs.readFileSync(require.resolve('../reader.html'), 'utf8');
const bounds = reader.slice(reader.indexOf('function clipBounds()'), reader.indexOf('function stopClip()'));

test('sentence clips include breathing room without crossing adjacent windows', () => {
  const lines = [[{start: .1, end: 1}, {start: 1.2, end: 2}, {start: 2, end: 3}]];
  const context = {lines, j: 0, idx: 0, sentence() { return lines[0][context.idx]; }};
  vm.runInNewContext(bounds, context);
  const first = context.clipBounds();
  assert.equal(first.start, 0);
  assert.equal(first.end, 1.1);
  context.idx = 1;
  const second = context.clipBounds();
  assert.equal(second.start, 1.1);
  assert.equal(second.end, 2);
  context.idx = 2;
  assert.equal(context.clipBounds().end, 3.22);
});
