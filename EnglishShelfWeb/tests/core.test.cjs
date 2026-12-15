const {test}=require('node:test'); const assert=require('node:assert/strict'); const fs=require('node:fs');
const {readZip,readEntry,validateManifest}=require('../core.js');
const fox=require('node:path').join(require('node:os').homedir(),'VSCodeProjects','LittleFox','import_packages');
const path=fox+'/Journey-to-the-West-sample-v2.zip';
const large=fox+'/Journey-to-the-West-v2.zip';
function diskFile(path){const fd=fs.openSync(path,'r'),size=fs.fstatSync(fd).size;let read=0;return {size,get read(){return read},slice(start=0,end=size){const len=end-start;read+=len;const b=Buffer.alloc(len);fs.readSync(fd,b,0,len,start);return new Blob([b])},close(){fs.closeSync(fd)}}}
test('loads ZIP index without reading entire archive and extracts one file',{skip: !fs.existsSync(path) && '本地示例教材未提供'},async()=>{const f=diskFile(path);try{const zip=await readZip(f);assert.ok(f.read<f.size/4);const m=validateManifest(JSON.parse(await(await readEntry(f,zip.get('manifest.json'))).text()),zip); const pdf=await readEntry(f,zip.get(m.episodes[0].pdf));assert.equal((await pdf.slice(0,4).text()),'%PDF');assert.ok(f.read<f.size)}finally{f.close()}});
test('rejects missing resources',()=>{assert.throws(()=>validateManifest({formatVersion:2,seriesId:'s',title:'S',episodes:[{id:'1',title:'T',pdf:'missing.pdf',pageAudio:{}}]},new Map()))});
test('indexes the large v2 textbook without loading the archive',{skip: !fs.existsSync(large) && '本地大型教材未提供'},async()=>{const f=diskFile(large);try{const entries=await readZip(f);assert.ok(entries.size>=1284);assert.ok(f.read<1024*1024);const manifest=JSON.parse(await(await readEntry(f,entries.get('manifest.json'))).text());validateManifest(manifest,entries);assert.equal(manifest.episodes.length,108);const before=f.read;const page=await readEntry(f,entries.get(manifest.episodes[0].pdf));assert.equal(await page.slice(0,4).text(),'%PDF');assert.ok(f.read-before<10*1024*1024)}finally{f.close()}});
test('v2 requires ordered non-overlapping sentence times for each audio page',()=>{
  const episode={id:'e',title:'Story',pdf:'e.pdf',pageAudio:{2:'e.mp3'}};
  const m={formatVersion:2,seriesId:'s',title:'Shelf',episodes:[episode]};
  const check=()=>validateManifest(m,new Set(['e.pdf','e.mp3']));
  assert.throws(check,/Story 第 2 页缺少/);
  episode.pageSentences={2:[{text:'Hi!',start:0,end:1},{text:'Hello!',start:0.9,end:2}]};
  assert.throws(check,/第 2 句/);
  episode.pageSentences[2][1].start=1;
  assert.equal(check(),m);
  m.formatVersion=1;
  assert.throws(check,/formatVersion/);
});
test('validates per-page orientation and cover references',()=>{
 const ep={id:'e',title:'Kite',pdf:'a.pdf',pageAudio:{},orientation:'mixed',pageOrientation:{1:'portrait',2:'landscape'},cover:'kite.jpg'};
 const m={formatVersion:2,seriesId:'s',title:'Stories',cover:'series.png',episodes:[ep]};
 const files=new Set(['series.png','a.pdf','kite.jpg']);
 const check=()=>validateManifest(m,files);
 assert.equal(check(),m);
 ep.orientation='portrait';
 assert.throws(check,/mixed/);
 delete ep.pageOrientation[1];
 assert.throws(check,/pageOrientation/);
 ep.pageOrientation={1:'portrait'};
 assert.equal(check(),m);
 files.delete('kite.jpg');
 assert.throws(check,/kite.jpg/);
});
