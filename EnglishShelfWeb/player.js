let ctx,
  source,
  serial = 0,
  timer,
  rec,
  stream,
  raf,
  phase = '',
  round = 1,
  after,
  bufferCache = {},
  sleepAt = 0,
  paused = null;
const reviewing = () => view == 'review',
  effective = () => (reviewing() ? reviewMode : mode),
  seg = () => reviewing() || (mode == 2 && !C.unit && lines[page()]?.length > 0);
let audioWatch, resuming;
function discardAudio() {
  const old = ctx;
  ctx = resuming = null;
  if (old && old.state !== 'closed') old.close().catch(() => {});
}
function audio() {
  if (ctx?.state === 'closed' || ctx?.state === 'interrupted') discardAudio();
  const current = ctx ||= new AudioContext();
  if (current.state === 'suspended' && resuming !== current) {
    resuming = current;
    current.resume().catch(() => {
      if (ctx === current && !source && !stream) discardAudio();
    }).finally(() => {
      if (resuming === current) resuming = null;
    });
  }
  return current;
}
function release() {
  cancelAnimationFrame(raf);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}
function halt() {
  cancelPdfPress();
  if(window.speechSynthesis?.speaking)window.speechSynthesis.cancel()
  serial++;
  clearTimeout(audioWatch);
  after = null;
  clearTimeout(timer);
  if (source) {
    source.onended = null;
    source.stop();
    source = null;
  }
  if (rec?.state == 'recording') rec.stop();
  release();
  phase = '';
  paused = null;
  round = 1;
}
function status(t) {
  phase = t;
  if (isStudy() && !dlg.open) paint();
}
function fail(t) {
  halt();
  status('');
  toast(t);
}
async function buffer(k, mine) {
  const r = item(k),
    n = eps[r.a][r.e][r.p],
    c = audio();
  if(mine){
 const decoded=await c.decodeAudioData(await clips[k].blob.arrayBuffer())
 const samples=decoded.getChannelData(0)
 let start=0,end=samples.length
 if(C.trim){
 const pad=Math.round(decoded.sampleRate*.15)
 start=Math.max(0,samples.findIndex(v=>Math.abs(v)>.014)-pad)
 while(end>start&&Math.abs(samples[end-1])<.014)end--
 end=Math.min(samples.length,end+pad)
 if(end-start<decoded.sampleRate*.25){start=0;end=samples.length}
 }
 const output=c.createBuffer(1,end-start,decoded.sampleRate)
 const trimmed=output.getChannelData(0);trimmed.set(samples.subarray(start,end))
 if(C.gain){const peak=trimmed.reduce((max,v)=>Math.max(max,Math.abs(v)),0);const gain=Math.min(4,.85/peak);for(let n=0;n<trimmed.length;n++)trimmed[n]*=gain}
 return output
}
  if (bufferCache[n]) return bufferCache[n];
  const book = books[r.a],
    ep = book.episodes[r.e];
  const file = await ShelfStorage.getAsset(
    db,
    book.generation,
    ep.pageAudio[r.p + 1],
    book.episodeAssets[ep.id],
  );
  const decoded = await c.decodeAudioData(await file.arrayBuffer());
  bufferCache = { [n]: decoded };
  return decoded;
}
function sound(buf, start, end, speed, done, t, el,whole,begin, retry = true) {
  const context = audio();
  const node = source = context.createBufferSource();
  const stamp = context.currentTime;
  node.buffer = buf;node.whole=whole;node.begin=begin;node.limit=end;
  node.playbackRate.value = speed;
  node.connect(context.destination);
  node.onended = () => {
    if (t != serial || source !== node) return;
    clearTimeout(audioWatch);
    source = null;
    cancelAnimationFrame(raf);
    done();
  };
  node.start(0, start, Math.max(0.01, end - start));
  node.position = () => Math.min(end, start + (context.currentTime - stamp) * speed);
  node.resumeAt = (pos) => sound(buf, pos, end, speed, done, serial, el,whole,begin);
  // A system interruption can freeze the audio clock without firing ended.
  let last = stamp;
  function checkClock() {
    if (source !== node || t !== serial || document.hidden) return;
    if (context.currentTime > last && context.state === 'running') {
      last = context.currentTime;
      audioWatch = setTimeout(checkClock, 1200);
      return;
    }
    const position = node.position();
    node.onended = null;
    node.stop();
    source = null;
    cancelAnimationFrame(raf);
    discardAudio();
    if (!retry) return fail('音频中断，请点播放继续');
    try {
      sound(buf, position, end, speed, done, t, el, whole, begin, false);
    } catch {
      fail('音频中断，请点播放继续');
    }
  }
  clearTimeout(audioWatch);
  audioWatch = setTimeout(checkClock, 1200);
  if (el) {
    function update() {
      el.value = node.position();
      raf = requestAnimationFrame(update);
    }
    update();
  }
}
async function listen(k, mine, whole, done, el, offset = 0, action) {
  let t = serial,
    r = item(k);
  try {
    let buf = await buffer(k, mine);
    if (t != serial) return;
    let bounds =
      mine || whole ? { start: 0, end: buf.duration } : ShelfCore.clipBounds(lines[eps[r.a][r.e][r.p]], r.i);
    let start = el && !mine ? r.start : bounds.start,
      end = Math.min(buf.duration, el && !mine ? r.end : bounds.end);
    if (end <= start) throw Error('时间轴超出音频');
    if(action&&view==='read'&&!origin){
      if(action==='tap')observe(action,k);else eventLog(action,k)
    }
    sound(buf, start + offset, end, mine ? C.voiceRate||1 : S.playback[effective()].speed, done, t, el,whole,start);
  } catch {
    if (t == serial) fail('播放失败，请重试或检查教材音频');
  }
}
function preview(k, mine = false) {
  halt();
  toast(mine ? '正在听我的录音' : '正在听原音');
  listen(k, mine, false, () => toast('播放完毕'));
}
function finish() {
  halt();
  paint();
}
function demo(whole=false) {
  halt();
  status('正在听原音');
  listen(id(), false, whole, finish,null,0,whole?'pagePlay':'tap');
}
function waitFor(seconds, cb) {
  let end = performance.now() + seconds * 1000,
    t = serial;
  after = cb;
  function tick() {
    if (t != serial) return;
    let n = (end - performance.now()) / 1000,
      clock = q('.clock');
    if (clock) {
      clock.style.setProperty('--angle', (Math.max(n, 0) / seconds) * 360 + 'deg');
      clock.innerHTML = '<b>' + Math.max(0, Math.ceil(n)) + '</b>';
    }
    if (n <= 0) {
      cb();
      return;
    }
    timer = setTimeout(tick, 60);
    after.pause = () => () => waitFor(n, cb);
  }
  tick();
}
function skipWait() {
  clearTimeout(timer);
  after();
}
function toggle() {
  if (paused) {
    let cb = paused;
    paused = null;
    cb();
    return;
  }
  if (source || (phase == '本页无音频' && after) || phase == '轮到你读啦' || phase == '准备继续') {
    const position = currentPosition();
    let old = phase,
      resume;
    if (source) {
      let n = source,
        p = n.position();
      n.onended = null;
      n.stop();
      source = null;
      resume = () => n.resumeAt(p);
    } else {
      clearTimeout(timer);
      resume = after.pause();
    }
    paused = () => {
      status(old);
      resume();
    };
    paused.position = position;
    status('已暂停');
    return;
  }
  if (phase) {
    finish();
    return;
  }
  start();
}
function start() {
  halt();
  audio();
  run();
}
function run(position = 0) {
  let m = effective();
  if (!lines[page()]?.length) {
    status('本页无音频');
    if (m && Object.keys(books[B].episodes[E].pageAudio).length) waitFor(2, advance);
    return;
  }
  status(m == 3 ? '第 ' + round + ' 遍' : '正在听原音');
  listen(
    id(),
    false,
    !seg(),
    () => {
      if (m == 0) {
        if (!reviewing()) completePage();
        return finish();
      }
      if (m == 2) {
        if (C.auto && seg()) return record(true);
        status('轮到你读啦');
        waitFor((seg() ? cur().end - cur().start : bufferCache[page()].duration) * C.factor, postRead);
        return;
      }
      if ((m == 3 && (C.repeat == 999 || round < C.repeat)) || (m == 4 && round < C.listen)) {
        round++;
        return delay(run);
      }
      advance();
    },
    null,
    position,
    m?'autoPlay':'pagePlay',
  );
}
function postRead() {
  if (C.echo) {
    status('对照原音');
    listen(id(), false, !seg(), nextRound);
  } else nextRound();
}
function nextRound() {eventLog('round',id());
  if (round < C.count) {
    round++;
    run();
  } else advance();
}
function delay(cb) {
  if (!S.playback[effective()].gap) return cb();
  status('准备继续');
  waitFor(S.playback[effective()].gap, cb);
}
function advance() {
  if (reviewing()) return delay(() => step(1, true));
  if (seg() && I + 1 < lines[page()].length) return step(1, true);
  completePage(); if (P + 1 == eps[B][E].length) {
    if (
      E + 1 < eps[B].length &&
      (mode == 4 ? C.continuous : S.playback[mode].chain) &&
      mode != 3 &&
      sleepAt != -1
    )
      return delay(() => {
        E++;
        P = I = 0;
        remember();
        start();
      });
    sleepAt = 0;
    finish();
    sheet(
      '本集完成',
      card(
        go('再学一次', 'closeSheet();P=I=0;remember();start()') +
          (E + 1 < eps[B].length ? go('下一集', 'closeSheet();E++;P=I=0;remember();start()') : '') +
          go('返回', 'closeSheet();back()'),
      ),
    );
    return;
  }
  if ((mode == 2 && !C.next) || (mode == 3 && !C.repeatNext)) return finish();
  delay(() => move(1, true));
}
function step(d, auto = false) {
  halt();
  if (reviewing()) {
    if (at + d >= queue.length) {
      paint();
      sheet(
        '本轮复习完成',
        card(go('再练一轮', 'closeSheet();at=0;loadReview()') + go('返回我的练习', "route('list')")),
      );
      return;
    }
    at = Math.max(0, at + d);
    loadReview();
  } else {
    const before=I;
    I = Math.max(0, Math.min(lines[page()].length - 1, I + d));
    if(!auto&&I!==before)observe(d<0?'back':'forward',id());
    remember();
    paint();
  }
  if (auto) start();
}
function canPageForward() {
  return P + 1 < eps[B][E].length || E + 1 < eps[B].length;
}
function move(d, auto = !!phase && !paused && effective() != 0) {
  if (d === 1 && !reviewing() && !canPageForward()) return;
  halt();
  if (reviewing()) return step(d, auto);
  if (d === 1 && P + 1 === eps[B][E].length) {
    E++;
    P = 0;
    if (sleepAt === -1) sleepAt = 0;
  } else {
    P = Math.max(0, Math.min(eps[B][E].length - 1, P + d));
  }
  I = 0;
  remember();
  paint();
  if (auto) start();
}
function back() {locked=false;
  sleepAt = 0;
  if (origin) {
    origin = false;
    loadReview();
  } else if (reviewing()) route('list');
  else {
    route('series');
    scrollTo(0, scrollY0);
  }
}
let audioPosition = null;
function currentPosition() {
  if (reviewing()) return null;
  return source && phase === '正在听原音' ? source.position() : (paused?.position ?? null);
}
function chooseMode() {
  audioPosition = currentPosition();
  sheet(
    '选择学习模式',
    card(
      (reviewing() ? reviews : modes)
        .map((t, i) => go(t, `selectMode(${i})`, effective() == i ? '✓' : ''))
        .join(''),
    ),
  );
}
function selectMode(m) {
  halt();
  const preserve = (m == 4 || mode == 4) && audioPosition != null && !reviewing();
  if (reviewing()) reviewMode = m;
  else {
    if (m === 4 && mode !== 4) C.previousMode = mode;
    mode = S.mode = m;
    save();
    sleepAt = 0;
  }
  closeSheet();
  if (preserve) {
    let pos = audioPosition;
    if (seg()) {
      const rows = lines[page()];
      I = rows.findIndex((row) => row.end > pos);
      if (I < 0) I = rows.length - 1;
      pos = Math.max(0, pos - ShelfCore.clipBounds(rows, I).start);
      remember();
    }
    paused = () => run(pos);
    paused.position = audioPosition;
    phase = '已暂停';
  }
  paint();
}
function sleepMenu() {
  sheet(
    '定时停止',
    card(
      [10, 15, 20, 30, 60, -1, 0]
        .map((v) =>
          go(
            v > 0 ? v + ' 分钟' : v ? '本集结束' : '关闭',
            `sleepAt=${v > 0 ? 'Date.now()+' + v * 60000 : v};closeSheet()`,
          ),
        )
        .join(''),
    ),
  );
}
setInterval(() => {
  if (sleepAt > 0 && Date.now() >= sleepAt) {
    sleepAt = 0;
    finish();
    toast('定时结束');
  }
}, 1000);
function coach() {
  let k = id(),
    r = cur(),
    mine = clips[k],
    recording = phase == '录音中',
    waiting = phase == '轮到你读啦',
    compact = !seg();
  let buttons = recording
    ? row(
        '<div class="wave red" id="live"></div>',
        b('读完了', 'endRec()', 'rec', 'stop'),
        b('取消', 'finish()'),
      )
    : waiting
      ? row(b('重新听', "if(seg())observe('tap',id());start()", 'soft'), b('我读完了', 'skipWait()', 'primary', 'done'))
      : phase == '准备继续'
        ? b('立即继续', 'skipWait()', 'soft')
        : seg()
          ? row(
              b('原音', 'demo()', 'teal', 'sound'),
              b(mine ? '重录' : '录音', 'record(false)', 'soft', 'mic'),
              mine && reviewing() ? b('我的录音', 'playMine()', 'teal', 'bars') : '',
              mine ? b('对比', 'compareSheet()', 'soft', 'bars') : '',
            )
          : '';
  if (!compact && !reviewing()) {
    const text=unpackKey(k)[4]
    let offset=0, sentence=''
    for (const [index,token] of tokens(k).entries()) {
      const at=text.toLowerCase().indexOf(token.toLowerCase(),offset)
      if(at<0)break
      sentence+=h(text.slice(offset,at))+`<button onclick="wordPanel('${k}',${index})">${h(text.slice(at,at+token.length))}</button>`
      offset=at+token.length
    }
    return `<section class="coach card follow">
      ${bar(star(k),b(I+1+' / '+lines[page()].length+' 句','sentenceMenu(I)','teal')+(mine?b('','playMine()','teal','bars','我的录音'):'<span style="width:44px"></span>'))}
      <div class="sentence">${sentence+h(text.slice(offset))}</div>
      ${row(b('上一句',I?'step(-1)':'','','back'),'<span class="teal">'+(phase||'跟读')+(effective()==2&&C.count>1?' · 第 '+round+' 轮':'')+'</span>',b('下一句',I<lines[page()].length-1?'step(1)':'','','next'))}
      ${waiting||recording||phase=='准备继续'?'<span class="clock"></span>':''}
      ${buttons}</section>`
  }
  return `<section class="coach card">${row(
    `<span class="${recording ? 'red' : 'teal'}">${phase || (compact ? '点空白听整页 · 点句听原音 · 长按查词' : '第 ' + (I + 1) + ' / ' + lines[page()].length + ' 句')}${effective() == 2 && C.count > 1 ? ' · 第 ' + round + ' 轮' : ''}</span>`,
    waiting || recording || phase == '准备继续' ? '<span class="clock"></span>' : '',
    buttons
  )}</section>`;
}
function study() {
  let rev = reviewing(),
    n = eps[B][E].length,
    r = cur(),
    tall = books[B].episodes[E].pageOrientation?.[P + 1] == 'portrait',
    m = effective(),
    play = b(
      '',
      phase == '录音中' ? 'endRec()' : 'toggle()',
      'play',
      phase == '录音中' ? 'stop' : phase && !paused ? 'pause' : 'play',
      phase == '录音中' ? '停止录音' : phase && !paused ? '暂停' : '播放',
    );
  let top = header(
    rev ? '难句复习' : names[B][E],
    b(rev ? '结束' : origin ? '复习' : '返回', 'back()', '', 'back'),
    b('设置', `options(${m})`, '', 'gear'),
    rev ? at + 1 + ' / ' + queue.length : '第 ' + (P + 1) + ' / ' + n + ' 页',
  );
  let center = rev
    ? `<div class="deck"><progress value="${at + 1}" max="${queue.length}"></progress><div class="card pad">${bar(sub(titles[B] + ' · ' + names[B][E]), star(id()))}<div class="sentence">${r.text}</div>${b('查看原页', 'originalPage()', 'teal', 'book')}${coach()}</div><br>${row(b('再练练', 'queue.push(id());step(1)', 'soft', 'repeat'), b(done(id()) ? '恢复复习' : '已掌握', `master('${id()}')`, 'primary', 'done'))}</div>`
    : m == 4
      ? `<div class="deck stack">${cover(B, 'med')}<h2>${names[B][E]}</h2>${sub(titles[B] + ' · 第 ' + (E + 1) + ' 集')}<progress id="audioProgress" max="1" value="0"></progress>${phase || '纯听模式'}${b('返回图文', 'audioPosition=currentPosition();selectMode(C.previousMode||0)', 'soft', 'book')}${b(sleepAt > 0 ? Math.ceil((sleepAt - Date.now()) / 60000) + ' 分钟' : sleepAt ? '本集结束' : '定时', 'sleepMenu()', 'soft', 'clock')}</div>`
      : `<div class="paperbox"><article class="paper">正在打开教材…</article></div>${coach()}`;
  return `<section id="study" class="${!rev && tall && m != 4 ? 'portrait' : ''}">${top}<div class="stage">${center}</div><footer>${b((rev ? reviews : modes)[m] + ' ﹀', 'chooseMode()', 'soft')}${row(b('', (rev ? at : P) ? 'move(-1)' : '', '', 'back', '上一个'), b('', 'start()', '', 'repeat', '重播'), play, b('', rev || canPageForward() ? 'move(1)' : '', '', 'next', '下一个'))}<div class="speed">${!rev&&m!=4?`<input type="range" min="1" max="${n}" value="${P+1}" aria-label="翻页" onchange="move(+this.value-1-P,false)" ${n<2||phase=='录音中'?'disabled':''}>`:''}${b(S.playback[effective()].speed + '×', `options(${m})`, 'soft')}</div></footer></section>`;
}
setInterval(() => {
  let p = q('#audioProgress');
  if (p && source) p.value = source.position() / source.buffer.duration;
}, 150);
document.addEventListener('keydown', (event) => {
  if (locked || !isStudy() || document.querySelector('dialog[open]') || event.target.matches('input,select')) return;
  if (event.key === ' ' && !event.target.closest('button')) {
    event.preventDefault();
    toggle();
  }
  if (event.key === 'ArrowLeft' && (reviewing() ? at : P)) move(-1);
  if (event.key === 'ArrowRight') move(1);
  if (event.key === 'Escape') back();
});
function write(k, data) {
  return new Promise((resolve, reject) => {
    let tx = db.transaction('takes', 'readwrite'),
      store = tx.objectStore('takes');
    if (data) store.put(data, k);
    else if (k == '*') store.clear();
    else store.delete(k);
    tx.oncomplete = () => {
      if (data) clips[k] = data;
      else if (k == '*') clips = {};
      else delete clips[k];
      resolve();
    };
    tx.onabort = () => reject(tx.error);
  });
}
function removeTake(k) {
  sheet(
    '确认删除',
    card(
      b(k == '*' ? '删除全部录音' : '删除本句录音', `erase('${k}')`, 'cell red') + go('取消', 'closeSheet()'),
    ) + label('不会影响教材与收藏。'),
  );
}
async function erase(k) {
  if(k==='*'&&!confirm('全部录音将被永久清除，请确认已备份。'))return;
  try {
    await write(k);
    closeSheet();
    paint();
    toast('已删除录音');
  } catch {
    toast('删除失败');
  }
}
async function record(auto) {
  if (!auto) halt();
  let k = id(),
    isRetake=!!clips[k],
    t = serial,
    parts = [];
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    return noMic(auto, '请使用支持录音的浏览器，通过 HTTPS 或 localhost 打开');
  status('准备麦克风…');
  try {
    let a = audio(),
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (t != serial) {
      mic.getTracks().forEach((x) => x.stop());
      return;
    }
    stream = mic;
    let analyser = a.createAnalyser();
    analyser.fftSize = 256;
    a.createMediaStreamSource(mic).connect(analyser);
    let arr = new Uint8Array(256),
      mr = (rec = new MediaRecorder(mic));
    mr.ondataavailable = (e) => parts.push(e.data);
    mr.onerror = () => {
      if (t == serial) fail('录音中断，原录音已保留');
    };
    mr.onstop = async () => {
      if (t != serial) return;
      clearTimeout(timer);
      release();
      status('保存中…');
      try {
        let blob = new Blob(parts, { type: mr.mimeType }),
          buf = await a.decodeAudioData(await blob.arrayBuffer());
        if (t != serial) return;
        if (buf.duration < 0.35 || !buf.getChannelData(0).some((x) => Math.abs(x) > 0.012))
          return fail('没有听清，请再录一次。原录音已保留');
        await write(k, { blob, time: Date.now(), duration: buf.duration });eventLog('take',k,1,undefined,{auto,duration:buf.duration});
        if(!auto&&isRetake)observe('retake',k);
        if (t != serial) return;
        toast('已保存最新录音');
        if (auto && C.compare) pair(nextRound);
        else if (auto) postRead();
        else finish();
      } catch {
        if (t == serial) fail('保存失败，原录音已保留');
      }
    };
    let voicedAt=0;mr.start();if(localSpeechEnabled&&view==='read'&&!origin&&(!auto||seg()))localReader(mic,k);
    status('录音中');
    function draw() {
      let el = q('#live');
      if (!el) return;
      analyser.getByteTimeDomainData(arr);
 if(C.silence){
 if(arr.some(x=>Math.abs(x-128)>5))voicedAt=performance.now()
 else if(voicedAt&&performance.now()-voicedAt>1200){endRec();return}
 }
      el.innerHTML = Array.from(
        { length: 16 },
        (_, i) => '<i style="height:' + Math.min(38, 4 + Math.abs(arr[i * 8] - 128) * 2) + 'px"></i>',
      ).join('');
      raf = requestAnimationFrame(draw);
    }
    draw();
    waitFor(auto ? (cur().end - cur().start) * C.factor : 60, endRec);
  } catch {
    if (t == serial) noMic(auto, '麦克风不可用，请检查网站权限。仍可听原音。');
  }
}
function noMic(auto, text) {
  if (auto) {
    C.auto = C.compare = false;
    save();
  }
  fail(text);
}
function endRec() {
  clearTimeout(timer);
  if (rec?.state == 'recording') rec.stop();
}
function playMine() {
  halt();
  status('我的录音');
  listen(id(), true, false, finish);
}
function pair(cb) {
  status(C.mineFirst?'我的录音':'对照原音');
  listen(id(), !!C.mineFirst, false, () => {
    timer = setTimeout(() => {
      status(C.mineFirst?'对照原音':'我的录音');
      listen(id(), !C.mineFirst, false, cb);
    }, 500);
  });
}
async function compareSheet() {
  let k = id(),
    r = clips[k];
  sheet('声音对比', label('正在准备…'));
  let t = serial;
  try {
    let [one, two] = await Promise.all([buffer(k, false), buffer(k, true)]);
    if (t != serial) return;
    function wave(buf, mine) {
      let start = mine ? 0 : cur().start,
        len = mine ? buf.duration : cur().end - start,
        data = buf.getChannelData(0),
        html = '';
      for (let i = 0; i < 38; i++) {
        let v = 0;
        for (let j = 0; j < 120; j++)
          v = Math.max(
            v,
            Math.abs(data[Math.floor((start + ((i + j / 120) * len) / 38) * buf.sampleRate)] || 0),
          );
        html += '<i style="height:' + Math.min(38, 4 + v * 80) + 'px"></i>';
      }
      return `<div class="pad">${bar('<b>' + (mine ? '我的录音' : '原音') + '</b>', sub(len.toFixed(1) + ' 秒'))}<div class="row teal">${b('', `sample(${mine})`, 'soft', 'play', '播放')}<div class="wave">${html}</div></div><input id="range${mine}" type="range" min="${start}" max="${start + len}" value="${start}" step=".01" onchange="sample(${mine},+this.value-this.min)"></div>`;
    }
    sheet(
      '声音对比',
      '<h3>' +
        cur().text +
        '</h3>' +
        label(new Date(r.time).toLocaleString() + ' 录制') +
        card(wave(one, false) + wave(two, true)) +
        label(C.mineFirst?'先听自己的录音，再听原音':'先听原音，间隔半秒再听自己的录音') +
        row(b('连续对比', 'compareNow()', 'primary', 'play'), b('停止', 'halt()', 'soft', 'stop')) +
        card(
          switchRow('循环对比', 'loop').replace(
            "change('loop'," + !C.loop + ')',
            "C.loop=!C.loop;save();this.classList.toggle('yes')",
          ),
        ) +
        row(b('重新录音', 'closeSheet();record(false)', 'teal'), b('删除录音', `removeTake('${k}')`, 'red')),
    );
  } catch {
    toast('无法打开音频');
  }
}
function sample(mine, offset = 0, cb = () => {}) {
  halt();
  listen(id(), mine, false, cb, q('#range' + mine), offset);
}
function compareNow() {
  sample(!!C.mineFirst, 0, () => {
    timer = setTimeout(
      () =>
        sample(!C.mineFirst, 0, () => {
          if (C.loop) timer = setTimeout(compareNow, 500);
        }),
      500,
    );
  });
}
document.onvisibilitychange = () => {
  if (document.hidden) {
    if (wordDialog.open) closeWord(false);
    settingsPause = null;
    halt();
    discardAudio();
    if (isStudy()) paint();
  }
};
window.onpagehide = () => { if (wordDialog.open) closeWord(false); halt(); discardAudio(); };
