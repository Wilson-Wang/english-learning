const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('favorites distinguish books, survive reload and skip changed sentences', () => {
  const books = ['a','b'].map(seriesId => ({seriesId, episodes:[{id:'one',pageSentences:{1:[{text:'Hello'}]}}]}));
  const data = new Map();
  const load = () => vm.runInNewContext(fs.readFileSync('practice.js','utf8')+'\n({toggleLine,lineKey,reviewItems})',
    {books, localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
  const {toggleLine,lineKey} = load();
  const keys = books.map(b=>lineKey(b,b.episodes[0],1,0));
  keys.forEach(toggleLine);
  const {reviewItems} = load();
  assert.deepEqual(Array.from(reviewItems(),item=>item.key),keys.slice().reverse());
  books[0].episodes[0].pageSentences[1][0].text = 'Changed';
  assert.equal(reviewItems().length,1);
  toggleLine(keys[1]);
  assert.equal(reviewItems().length,0);
});
