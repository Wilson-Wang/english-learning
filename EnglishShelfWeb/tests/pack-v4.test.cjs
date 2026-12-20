const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {validateManifest} = require('../core');
const doc = fs.readFileSync('../Tools/textbook/教材包规范.md','utf8');
const sample = JSON.parse(doc.split('```json')[1].split('```')[0]);
const files = new Set(['cover.jpg','01/cover.jpg','01/book.pdf','01/001.mp3']);
test('published v4 example imports without a book-wide dictionary',()=>{
  assert.equal(validateManifest(sample,files),sample);
});
for (const [name,mutate,reason] of [
  ['revision',m=>m.packageVersion=0,/packageVersion/],
  ['sentence translation',(_,r)=>delete r.translation,/译文/],
  ['word order',(_,r)=>r.words.reverse(),/顺序/],
  ['missing gloss',(_,r)=>delete r.words[1].meaning,/释义/],
  ['missing sense',(_,r)=>delete r.phrases[0].senseId,/senseId/],
  ['range overflow',(_,r)=>r.phrases[0].last=6,/短语/],
  ['overlap',(_,r)=>r.phrases.push({...r.phrases[0]}),/短语/],
  ['empty region',(_,r)=>r.regions=[],/句框/]
]) test('reject invalid v4 '+name,()=>{
  const m=structuredClone(sample);
  mutate(m,m.episodes[0].pageSentences[1][0]);
  assert.throws(()=>validateManifest(m,files),reason);
});
