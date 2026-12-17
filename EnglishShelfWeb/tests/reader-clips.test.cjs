const {test} = require('node:test');
const assert = require('node:assert/strict');
const {clipBounds} = require('../core.js');

test('sentence clips include breathing room without crossing adjacent windows', () => {
  const lines = [[{start: .1, end: 1}, {start: 1.2, end: 2}, {start: 2, end: 3}]];
  const first = clipBounds(lines[0], 0);
  assert.equal(first.start, 0);
  assert.equal(first.end, 1.1);
  const second = clipBounds(lines[0], 1);
  assert.equal(second.start, 1.1);
  assert.equal(second.end, 2);
  assert.equal(clipBounds(lines[0], 2).end, 3.22);
});
