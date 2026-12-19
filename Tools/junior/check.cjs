// Run with Playwright installed and CINDERELLA_ZIP pointing to the full, private book.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');
const dir = path.resolve('EnglishShelfWeb'),
  book = process.argv[2];
assert(book && fs.existsSync(book), 'Set CINDERELLA_ZIP');
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0].slice(1));
  if (
    ![
      '英语书架.html',
      'sw.js',
      'manifest.webmanifest',
      'apple-touch-icon.png',
      'icon-192.png',
      'icon-512.png',
    ].includes(name)
  )
    return res.writeHead(404).end();
  res.setHeader(
    'Content-Type',
    name.endsWith('js')
      ? 'application/javascript'
      : name.endsWith('html')
        ? 'text/html;charset=utf-8'
        : name.endsWith('png')
          ? 'image/png'
          : 'application/json',
  );
  fs.createReadStream(path.join(dir, name)).pipe(res);
});
async function run() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port + '/英语书架.html';
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || undefined,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  const errors = [];
  let p,
    accept = true;
  async function fresh() {
    p = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true });
    p.setDefaultTimeout(240000);
    p.on('pageerror', (e) => {
      console.error(e);
      errors.push(e.message);
    });
    p.on('dialog', (d) => (accept ? d.accept() : d.dismiss()));
    await p.goto(url);
    await wait('navigator.serviceWorker.controller && q(".empty")');
  }
  const click = (t) => p.getByRole('button', { name: t, exact: true }).first().click(),
    wait = (s) => p.waitForFunction(s),
    ev = (s) => p.evaluate(s);
  async function load(file = book) {
    await p.setInputFiles('#file', file);
    await p.click('.import-close');
    const msg = await p.locator('.import-message').textContent();
    assert.match(msg, /导入完成/);
  }
  try {
    await fresh();
    await load();
    await click('开始阅读');
const data=await p.evaluate(async()=>{
const b=books[0],ctx=new AudioContext(),bad=[]
let pages=0,audios=0,rows=0,words=0
for(const e of b.episodes){
 const get=path=>ShelfStorage.getAsset(db,b.generation,path,b.episodeAssets[e.id])
 const doc=await (await window.pdfReady).getDocument({data:new Uint8Array(await(await get(e.pdf)).arrayBuffer())}).promise
 if(doc.numPages!==Object.keys(e.pageOrientation).length)bad.push(e.id)
 for(let i=1;i<=doc.numPages;i++){
 pages++
 const v=(await doc.getPage(i)).getViewport({scale:1})
 if(e.pageOrientation[i]!=(v.width>v.height?'landscape':'portrait'))bad.push([e.id,i,'dir'])
 if(!e.pageAudio[i])continue
 audios++
 const a=await ctx.decodeAudioData(await(await get(e.pageAudio[i])).arrayBuffer())
 for(const r of e.pageSentences[i]){
 rows++;words+=r.words?.length||0
 if(r.end>a.duration+.001)bad.push([e.id,i,r.end,a.duration])
 }
 }
 await doc.destroy()
}
await ctx.close()
return {pages,audios,rows,words,bad}
})
console.log(book,JSON.stringify(data).slice(0,900))
await ev('mode=0;P=3;I=0;paint()')
await p.waitForSelector('.word-hit')
await p.locator('.word-hit').first().tap();await wait('!!source && !!q(".lit")')
await p.setViewportSize({width:768,height:1024});await p.waitForSelector('.word-hit')
await p.locator('.word-hit').first().click({delay:600});assert(await p.inputValue('#meaning'))
assert.deepEqual(errors,[]);assert.deepEqual(data.bad,[]);console.log('PASS')
}finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
