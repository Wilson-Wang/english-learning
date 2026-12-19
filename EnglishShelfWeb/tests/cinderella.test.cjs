const { test } = require('node:test');
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm');
const ShelfCore = require('../core'),
  ShelfStorage = require('../storage');
const file = process.env.CINDERELLA_ZIP;
test('review progression, same-day retry, leap day, year and interval cap', () => {
  const s = fs.readFileSync('learning.js', 'utf8');
  const { gradePlan, day } = vm.runInNewContext(
    s.slice(s.indexOf('function day('), s.indexOf('function eventLog(')) +
      s.slice(s.indexOf('const intervals'), s.indexOf('function examples(')) +
      ';({gradePlan,day})',
  );
  let plan = gradePlan({}, 2, '2024-02-28');
  assert.equal(plan.due, '2024-02-29');
  assert.equal(gradePlan(plan, 2, '2024-02-28'), plan);
  for (const n of [3, 7, 14, 30, 30, 30]) {
    const today = plan.due;
    plan = gradePlan(plan, 2, today);
    assert.equal(plan.due, day(n, new Date(today + 'T12:00:00')));
  }
  assert.equal(plan.mastered, true);
  const fail = gradePlan(plan, 0, '2024-12-31');
  assert.equal(fail.due, '2025-01-01');
  assert.equal(fail.stage, 4);
  for (const grade of [0, 1, 2]) assert.equal(gradePlan(fail, grade, '2024-12-31').stage, 4);
  assert.equal(gradePlan({}, 0, '2024-12-31').stage, 0);
});
test(
  'Cinderella v3 malformed packages and update rollback',
  { skip: !file && 'Set CINDERELLA_ZIP' },
  async (t) => {
    const f = new Blob([fs.readFileSync(file)]),
      index = await ShelfCore.readZip(f);
    const m = JSON.parse(await (await ShelfCore.readEntry(f, index.get('manifest.json'))).text());
    assert.equal(m.formatVersion, 3);
    for (const [name, change, pattern] of [
      ['version', (a) => (a.formatVersion = 4), /formatVersion/],
      ['duplicate ID', (a, e) => (a.episodes[1].id = e.id), /重复/],
      ['path traversal', (a, e) => (e.pdf = '../x.pdf'), /路径/],
      ['missing audio', (a, e) => (e.pageAudio[2] = 'missing.mp3'), /缺少文件/],
      ['orientation', (a, e) => (e.orientation = 'portrait'), /orientation/],
      ['missing page', (a, e) => delete e.pageOrientation[3], /pageOrientation/],
      ['missing sentence', (a, e) => delete e.pageSentences[2], /时间轴/],
      ['negative start', (a, e, r) => (r.start = -1), /时间范围/],
      ['zero duration', (a, e, r) => (r.end = r.start), /时间范围/],
      ['overlap', (a, e, r) => (e.pageSentences[2][1].start = r.start), /时间范围/],
      ['region overflow', (a, e, r) => (r.regions[0] = [0.9, 0.5, 0.2, 0.2]), /句子坐标/],
      ['empty word box', (a, e, r) => (r.words[0].rect = [0, 0, 0, 0]), /单词坐标/],
      ['invalid meaning', (a) => (Object.values(a.dictionary)[0].meaning = 1), /词典/],
    ])
      await t.test(name, () => {
        const a = structuredClone(m),
          e = a.episodes[0];
        change(a, e, e.pageSentences[2][0]);
        assert.throws(() => ShelfCore.validateManifest(a, index), pattern);
      });
    const { indexedDB, IDBKeyRange } = require('fake-indexeddb');
    Object.assign(global, { indexedDB, IDBKeyRange });
    const db = await ShelfStorage.open('test-cinderella');
    t.after(() => db.close());
    const c = {
      db,
      books: [],
      crypto,
      Blob,
      setInterval,
      clearInterval,
      ShelfCore,
      ShelfStorage,
      confirm: () => true,
      setImportStatus() {},
      renderSeries() {},
      refresh: async () => {
        c.books = await ShelfStorage.list(db);
      },
    };
    const s = fs.readFileSync('app.js', 'utf8');
    vm.runInNewContext(
      s.slice(s.indexOf('async function importBook('), s.indexOf("document.addEventListener('click'")),
      c,
    );
    await assert.rejects(c.importBook(f.slice(0, -1)), /ZIP/);
    await assert.rejects(c.importBook(f, 'other'), /不属于/);
    c.navigator = { storage: { estimate: async () => ({ usage: 99, quota: 100 }) } };
    await assert.rejects(c.importBook(f), /空间不足/);
    delete c.navigator;
    // Skip image decoding in Node. The browser suite checks the original cover.
    c.ShelfCore = {
      ...ShelfCore,
      validateManifest(...args) {
        const a = ShelfCore.validateManifest(...args);
        delete a.cover;
        for (const e of a.episodes) delete e.cover;
        return a;
      },
    };
    await c.importBook(f);
    const count = () =>
      new Promise((resolve) => {
        const req = db.transaction('assets').objectStore('assets').count();
        req.onsuccess = () => resolve(req.result);
      });
    const before = await count(),
      generation = c.books[0].generation;
    c.confirm = () => false;
    await c.importBook(f);
    assert.equal(c.books[0].generation, generation);
    c.confirm = () => true;
    const entry = index.get(m.episodes.at(-1).pageAudio[11]);
    const h = new DataView(await f.slice(entry.offset, entry.offset + 30).arrayBuffer());
    const i = entry.offset + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    const byte = new Uint8Array(await f.slice(i, i + 1).arrayBuffer());
    byte[0] ^= 1;
    await assert.rejects(c.importBook(new Blob([f.slice(0, i), byte, f.slice(i + 1)])), /校验失败/);
    assert.equal(await count(), before);
    assert.equal((await ShelfStorage.list(db))[0].generation, generation);
  },
);
