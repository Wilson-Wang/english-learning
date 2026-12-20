// Run with Playwright installed and CINDERELLA_ZIP pointing to the full, private book.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const http = require('node:http');
const fs = require('node:fs');
const dir = path.resolve(__dirname, '..'),
  book = process.env.CINDERELLA_ZIP;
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
    p = await browser.newPage({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
    p.setDefaultTimeout(20000);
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
    await p.waitForSelector('canvas');
    const initial = await ev('[E,P,I,mode]');
    for (const [width, height] of [[768,1024],[1024,768],[820,1180],[1180,820],[1024,768]]) {
      await p.setViewportSize({width,height});
      await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
      assert.deepEqual(await ev('[E,P,I,mode]'), initial);
      assert.equal(await ev("getComputedStyle(q('.paper')).transform"), 'none');
      assert(await p.evaluate(() => {
        const screen = q('#study').getBoundingClientRect();
        const frame = q('.paperbox').getBoundingClientRect();
        const pageRect = q('.paper').getBoundingClientRect();
        return Math.abs(screen.height-innerHeight)<1 && Math.abs(screen.width-innerWidth)<1 &&
          pageRect.width<=frame.width+1 && pageRect.height<=frame.height+1 &&
          Math.min(Math.abs(frame.width-pageRect.width),Math.abs(frame.height-pageRect.height))<1;
      }), 'Reader fills the viewport and PDF fits the available area');
    }
    console.log('rotation OK');
    const result = await p.evaluate(async () => {
      let pages = 0,
        audios = 0,
        sentences = 0,
        words = 0,
        errors = [];
      const book = books[0],
        audioCtx = new AudioContext();
      for (const [e, ep] of book.episodes.entries()) {
        const asset = (path) => ShelfStorage.getAsset(db, book.generation, path, book.episodeAssets[ep.id]);
        const pdf = await (
          await window.pdfReady
        ).getDocument({ data: new Uint8Array(await (await asset(ep.pdf)).arrayBuffer()) }).promise;
        for (let n = 1; n <= pdf.numPages; n++) {
          const v = (await pdf.getPage(n)).getViewport({ scale: 1 });
          if (ep.pageOrientation[n] != (v.height > v.width ? 'portrait' : 'landscape'))
            errors.push([e, n, 'orientation']);
          pages++;
          if (!ep.pageAudio[n]) continue;
          const buf = await audioCtx.decodeAudioData(await (await asset(ep.pageAudio[n])).arrayBuffer());
          audios++;
          let end = 0;
          for (const [i, r] of ep.pageSentences[n].entries()) {
            const bounds = ShelfCore.clipBounds(ep.pageSentences[n], i);
            if (
              r.start < end ||
              r.end > buf.duration + 0.001 ||
              r.start >= r.end ||
              bounds.start > r.start ||
              bounds.end < r.end ||
              !r.regions.length
            )
              errors.push([e, n, i, 'time/region']);
            end = r.end;
            sentences++;
            for (const w of r.words) {
              words++;
              let [x, y, a, b] = w.rect;
              if (
                !book.dictionary[w.text.toLowerCase()]?.meaning ||
                !r.regions.some(
                  ([l, t, width, height]) =>
                    x + a / 2 >= l && x + a / 2 <= l + width && y + b / 2 >= t && y + b / 2 <= t + height,
                )
              )
                errors.push([e, n, i, w.text]);
            }
          }
        }
        await pdf.destroy();
      }
      await audioCtx.close();
      return { pages, audios, sentences, words, errors };
    });
    console.log('content', result);
    assert.deepEqual(result, { pages: 144, audios: 120, sentences: 473, words: 2372, errors: [] });
    const hits = await p.evaluate(async () => {
      let checked = 0,
        failures = [];
      for (E = 0; E < 12; E++)
        for (P = 0; P < 12; P++) {
          I = mode = 0;
          paint();
          await displayPDF();
          const targets = document.querySelectorAll('.word-hit');
          if (!q('canvas') || targets.length !== lines[page()].reduce((n, r) => n + r.words.length, 0))
            failures.push([E, P, 'count']);
          for (const el of targets) {
            const r = el.getBoundingClientRect(),
              hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            if (hit !== el) failures.push([E, P, el.dataset.line, el.dataset.word, hit?.className]);
            checked++;
          }
        }
      E = P = 0;
      paint();
      return { checked, failed: failures.length, examples: failures.slice(0, 5) };
    });
    console.log('DOM', hits);
    assert.deepEqual(hits, { checked: 2372, failed: 0, examples: [] });
    const misses = [];
    for (const [width, height] of [
      [1024, 768],
      [768, 1024],
      [1180, 820],
      [820, 1180],
    ]) {
      await p.setViewportSize({ width, height });
      await wait('Math.abs(q("#study").clientHeight - innerHeight) < 1');
      for (let m = 0; m < 5; m++)
        for (let j of [0, 1, 10, 11]) {
          const layout = await p.evaluate(
            async ([m, j]) => {
              mode = m;
              P = j;
              I = 0;
              paint();
              if (m !== 4) await displayPDF();
              const els = ['header', 'footer', '.stage', m === 4 ? '.deck' : 'canvas'];
              const issues = els.filter((sel) => {
                const r = q(sel)?.getBoundingClientRect();
                return (
                  !r ||
                  !r.width ||
                  !r.height ||
                  r.y < -0.1 ||
                  r.bottom > innerHeight + 0.1 ||
                  r.x < -0.1 ||
                  r.right > innerWidth + 0.1
                );
              });
              if (
                document.documentElement.scrollWidth > innerWidth ||
                document.body.scrollHeight > innerHeight
              )
                issues.push('overflow');
              return issues;
            },
            [m, j],
          );
          if (layout.length) misses.push([width, m, j, layout]);
        }
    }
    console.log('80 layouts', misses);
    const original = await ev('JSON.stringify([C,S.playback])');
    await ev('mode=1;E=P=I=0;S.playback[1].gap=0;start();toggle()');
    assert.equal(await ev('!!paused'), true);
    await ev('toggle()');
    await wait('P===1&&!!source');
    await ev('move(1,true);move(1,true);move(-1,true)');
    await wait('P===2&&!!source');
    await ev('halt();P=1;I=0;mode=2;C.unit=false;C.auto=false;C.echo=true;C.count=2;C.factor=3;start()');
    await wait('!!source');
    await ev('source.stop()');
    await wait("phase==='轮到你读啦'");
    await ev('toggle()');
    assert(await ev('!!paused'));
    await ev('toggle();skipWait()');
    await wait("phase==='对照原音'&&!!source");
    await ev('source.stop()');
    await wait('round===2&&!!source');
    await ev('halt();mode=3;C.repeatNext=false;C.repeat=2;S.playback[3].gap=0;start()');
    await wait('!!source');
    await ev('source.stop()');
    await wait('round===2&&!!source');
    await ev('source.stop()');
    await wait('!phase&&P===1');
    await ev('C.repeat=999;start()');
    await wait('!!source');
    await ev('source.stop()');
    await wait('round===2&&!!source');
    await ev('halt();mode=4;start()');
    await wait('!!source');
    await ev('sleepAt=Date.now()+100');
    await wait('!phase&&!source&&!sleepAt');
    await ev('mode=1;S.playback[1].chain=true;P=11;start();skipWait()');
    await wait('E===1&&P===0');
    await ev('halt();E=P=11;start();skipWait()');
    await wait('dlg.open');
    assert(!(await ev("dlg.textContent.includes('下一集')")));
    await p.evaluate((s) => {
      closeSheet();
      halt();
      Object.assign(C, JSON.parse(s)[0]);
      S.playback = JSON.parse(s)[1];
      E = 0;
      mode = 0;
      P = 1;
      I = 0;
      paint();
    }, original);
    console.log('playback OK');
    await ev('halt(); P=1; I=0; mode=0; start()');
    await wait('source && ctx.currentTime > 0');
    await ev('toggle(); ctx.suspend()');
    await ev('toggle()');
    await p.waitForFunction(() => source && ctx.state === 'running', null, {timeout: 1800});
    await ev('halt(); ctx.close()');
    await ev('start()');
    await wait('source && ctx.state === "running"');
    await ev('halt(); Object.defineProperty(ctx,"state",{value:"interrupted",configurable:true}); start()');
    await wait('source && ctx.state === "running"');
    await ev('halt(); start()');
    await wait('!!source');
    await ev('ctx.suspend()');
    await wait('source && ctx.state === "running" && source.position()>0');
    await ev('window.dispatchEvent(new Event("pagehide"))');
    assert(await ev('!source && !phase && !ctx'));
    await ev('start()');
    await wait('source && ctx.state === "running"');
    await ev('halt()');
    console.log('audio recovery OK');

    await ev('mode=0;P=1;I=0;paint()');
    await p.waitForSelector('.word-hit');
    const firstWord = p.locator('.word-hit').first();
    const very = p.locator('.word-hit').nth(7);
    await very.click({delay:120});
    await wait('!!source');
    await ev('halt();paint()');
    await p.locator('.paper').dblclick({position:{x:3,y:3}});
    await p.waitForTimeout(350);
    assert(await ev('!phase && !wordDialog.open && !pdfPress'));
    assert.equal(await ev("getComputedStyle(q('.paper')).transform"),'none');
    const swipe = async dx => {
      const box = await p.locator('.paper').boundingBox();
      await p.mouse.move(box.x+box.width/2,box.y+box.height/2);
      await p.mouse.down();
      await p.mouse.move(box.x+box.width/2+dx,box.y+box.height/2,{steps:5});
      await p.mouse.up();
    };
    await firstWord.tap();
    await swipe(-140);
    await wait('P===2 && !!q(".word-hit")');
    await swipe(140);
    await wait('P===1 && !!q(".word-hit")');
    await p.waitForTimeout(350);
    assert(await ev('!source && !wordDialog.open'));
    for (const [width,height] of [[1024,768],[768,1024],[1180,820],[820,1180]]) {
      await p.setViewportSize({width,height});
      await wait('Math.abs(q("#study").clientHeight-innerHeight)<1');
      await ev('window.zoomChecks=[];');
      await p.evaluate(() => {
        document.addEventListener('touchend', e => {
          if (e.target.closest('.paperbox')) window.zoomChecks.push(e.defaultPrevented);
        }, {once:true});
      });
      await very.tap();
      await very.tap();
      await p.waitForTimeout(400);
      assert(await ev('!wordDialog.open && !!source'));
      await ev('halt();paint()');
      const target = await very.boundingBox();
      const touch = await p.context().newCDPSession(p);
      const finger = {x:target.x+target.width/2,y:target.y+target.height/2};
      await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[finger]});
      await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...finger,x:finger.x+9}]});
      await wait('wordDialog.open');
      await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await touch.detach();
      assert.deepEqual(await ev('window.zoomChecks'),[true]);
      assert.deepEqual(await ev('[visualViewport.scale,innerWidth,wordDialog.open]'),[1,width,true]);
      await click('关闭词卡');
      assert.equal(await ev('visualViewport.scale'),1);
    }
    console.log('mobile viewport double-tap OK');
    assert(await ev('!source && !phase'));
    await firstWord.tap();
    await very.tap();
    await wait('!!source && !source.whole && !!q(".lit") && !wordDialog.open');
    await very.click({delay:600});
    assert.equal(await p.textContent('#gloss'), '非常');
    assert.match(await p.textContent('.word-gloss small'), /副词/);
    assert.equal(await p.textContent('.word-card mark'), 'very');
    await p.click('#gloss');
    assert.equal(await p.textContent('#gloss'), '点击查看释义');
    await p.click('#gloss');
    await click('慢速听');
    await click('听例句');
    await wait('!!source');
    await p.click('#gloss', {delay:650});
    assert.equal(await p.inputValue('#meaning'), '非常');
    await click('取消');
    await click('收藏生词');
    await click('取消收藏');
    await click('撤销');
    await p.click('#gloss', {delay:650});
    await p.fill('#meaning', '非常，很');
    await click('保存');
    assert.equal(await p.textContent('#gloss'), '非常，很');
    for(const [width,height] of [[1024,768],[768,1024],[1180,820],[820,1180]]) {
      await p.setViewportSize({width,height});
      await p.waitForFunction(()=>{const r=wordDialog.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight});
    }
    await p.mouse.click(4,4);
    await wait('!wordDialog.open && !!source');
    await ev('toggle();wordPanel(id(),3)');
    assert.match(await p.textContent('.word-gloss small'), /名词/);
    await click('关闭词卡');
    assert(await ev('!!paused && !source'));
    await ev('halt();mode=2;status("轮到你读啦");waitFor(8,finish);wordPanel(id(),0)');
    await click('关闭词卡');
    assert(await ev('phase==="轮到你读啦" && !!after'));
    await ev('halt();mode=0;paint()');
    console.log('word card OK');
    await click('自主阅读 ﹀');
    await click('跟读练习');
    await click('收藏');
    await click('录音');
    await wait("phase=='录音中'");
    await p.waitForTimeout(1100);
    await click('读完了');
    await wait('clips[id()]');
    const first = await ev('clips[id()].time');
    await click('重录');
    await wait("phase=='录音中'");
    await click('取消');
    assert.equal(first, await ev('clips[id()].time'));
    await click('重录');
    await wait("phase=='录音中'");
    await p.waitForTimeout(950);
    await click('读完了');
    await wait('!phase');
    assert((await ev('clips[id()].time')) > first);
    const latest = await ev('clips[id()].time');
    await p.evaluate(async () => {
      const m = navigator.mediaDevices;
      m.getUserMedia = async () => {
        throw new DOMException('Denied', 'NotAllowedError');
      };
      try {
        await record(false);
      } finally {
        delete m.getUserMedia;
      }
    });
    assert.deepEqual(await ev('[clips[id()].time,phase]'), [latest, '']);
    await click('返回');
    await click('书架');
    await click('练习');
    await click('选一组');
    await p.locator('dialog .cell').first().click();
    await click('听例句 · 看答案');
    await click('记住了');
    await click('稍后继续');
    await click('学习');
    await click('近 30 天');
    await click('设置');
    await click('备份与恢复');
    await click('导出学习数据');
    const dl = p.waitForEvent('download');
    await p.click('.download');
    const backup = await (await dl).path();
    const bytes = fs.readFileSync(backup);
    const snapshot =
      '[S.fav.length,Object.keys(learn.words).length,Object.keys(learn.schedule).length,Object.keys(learn.events).length,Object.keys(clips).length,learn.session.length,S.mode]';
    const expected = await ev(snapshot);
    console.log('export', expected);
    await p.close();
    await fresh();
    await click('设置');
    const restore = async (buf) => {
      await click('备份与恢复');
      await p.setInputFiles('#restoreFile', { name: 'study.zip', mimeType: 'application/zip', buffer: buf });
    };
    const corrupt = Buffer.from(bytes);
    corrupt[100] ^= 1;
    await restore(corrupt);
    await wait('q("#backupResult").textContent.includes("校验失败")');
    assert.equal(await ev('S.fav.length'), 0);
    await click('完成');
    for (let n = 0; n < 2; n++) {
      await restore(bytes);
      await wait('!dlg.open');
      assert.deepEqual(await ev(snapshot), expected);
    }
    await click('书架');
    await load();
    await click('继续第 1 集');
    await wait('!!clips[id()]');
    assert.equal(await ev('activeBatch().length'), 1);
    await click('对比');
    await click('连续对比');
    await wait('!!source');
    await click('完成');
    await click('返回');
    await click('书架');
    // Reading and comparing recordings can add timed events after restoration.
    const beforeUpdate = await ev(snapshot);
    await load();
    assert.deepEqual(await ev(snapshot), beforeUpdate);
    await p.context().setOffline(true);
    await p.reload();
    await click('继续阅读');
    await p.waitForSelector('.word-hit');
    await click('我的录音');
    await wait('!!source');
    console.log('backup, reimport, offline OK');
    assert.deepEqual(misses, []);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.close());
