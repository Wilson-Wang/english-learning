const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
test('v0.3 favorites migrate across books, preserve exact sentence and skip changed text', () => {
  const books = ["a'b", 'b'].map((seriesId) => ({
    seriesId,
    episodes: [{ id: 'one', pageSentences: { 12: [{ text: "It's Pip!" }] } }],
  }));
  const data = new Map([
    [
      'EnglishShelf.sentences.v1',
      JSON.stringify(books.map((book) => JSON.stringify([book.seriesId, 'one', 12, 0, "It's Pip!"]))),
    ],
  ]);
  const locations = new Map(books.map((b, a) => [JSON.stringify([b.seriesId, 'one']), [a, 0]]));
  const { sentenceKey, item, initialPreferences } = vm.runInNewContext(
    fs.readFileSync('library.js', 'utf8') + '\n({sentenceKey,item,initialPreferences})',
    { books, locations, h: (t) => t, defaults: {}, localStorage: { getItem: (k) => data.get(k) } },
  );
  const { fav } = initialPreferences();
  assert.equal(fav[0], sentenceKey(0, 0, 11, 0));
  assert.equal(fav[0].includes("'"), false);
  assert.equal(item(fav[1]).a, 1);
  books[0].episodes[0].pageSentences[12][0].text = 'Changed';
  assert.equal(item(fav[0]), null);
});
