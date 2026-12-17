const favoritesKey = 'EnglishShelf.sentences.v1';
const savedLines = () => JSON.parse(localStorage.getItem(favoritesKey) || '[]');
const lineKey = (book, episode, page, i) =>
  JSON.stringify([book.seriesId, episode.id, page, i, episode.pageSentences[page][i].text]);

function toggleLine(key) {
  const keys = savedLines();
  const next = keys.includes(key) ? keys.filter(k => k !== key) : [key, ...keys];
  try { localStorage.setItem(favoritesKey, JSON.stringify(next)); }
  catch { notify('无法保存收藏，请检查设备存储空间'); return false; }
  return true;
}

function reviewItems() {
  const items = [];
  for (const key of savedLines()) {
    const [id, ep, page, i, text] = JSON.parse(key);
    const book = books.find(b => b.seriesId === id);
    const episode = book?.episodes.find(e => e.id === ep);
    if (episode?.pageSentences?.[page]?.[i]?.text === text)
      items.push({book, episode, page, i, key});
  }
  return items;
}

function openPractice(single) {
  const items = single ? [single] : reviewItems();
  const dialog = document.createElement('dialog');
  dialog.className = 'practice';
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  let pos = 0, token = 0, ctx, source, stream, recorder, take, original, timeout;
  function releaseMic() {
    clearTimeout(timeout);
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
  }
  function stop() {
    token++;
    if (source) { source.onended = null; source.stop(); source = null; }
    if (recorder?.state === 'recording') recorder.stop();
    releaseMic();
    status('已停止');
  }
  function status(text, busy = false) {
    find('output').textContent = text;
    find('[data-stop]').hidden = !busy;
    dialog.querySelectorAll('[data-record],[data-original],[data-repeat]').forEach(b => b.disabled = busy);
    dialog.querySelectorAll('[data-take]').forEach(b => b.disabled = !take || busy);
  }
  function render() {
    const item = items[pos];
    dialog.innerHTML = '<header><strong>' + (single ? '录音跟读' : '★ 难句复习') +
      '</strong><button data-close>关闭</button></header>';
    if (!item) {
      dialog.insertAdjacentHTML('beforeend','<p>还没有难句。进入「跟读练习」，按句跟读时点 ☆ 收藏。</p>');
      return;
    }
    const {book, episode, page, i} = item;
    dialog.insertAdjacentHTML('beforeend', `
      <p>${h(book.title)} · ${h(episode.title)} · 第 ${page} 页 · 第 ${i+1} 句</p>
      <blockquote>${h(episode.pageSentences[page][i].text)}</blockquote>
      <output aria-live="polite"></output>
      <div><button data-original>▶ 原音</button><button data-repeat>听 3 遍</button><button data-record class="accent">● 开始录音</button><button data-stop hidden>停止</button></div>
      <div><button data-take>我的录音</button><button data-take class="accent" data-compare>原音 → 录音</button></div>
      <p>录音最多 60 秒，仅供本次试听。重录、换句或关闭后清除。</p>
      ${single ? '' : `<div><button data-prev ${pos?'':'disabled'}>上一句</button>${pos+1} / ${items.length}<button data-next ${pos+1===items.length?'disabled':''}>下一句</button></div>
      <div><button data-random ${items.length<2?'disabled':''}>随机一句</button><button data-page>看原页</button><button data-done>已掌握</button></div>
      <details><summary>全部难句（${items.length}）</summary>${items.map((r,n)=>'<button data-index="'+n+'">'+h(r.episode.pageSentences[r.page][r.i].text)+'</button>').join('')}</details>`}`);
    status('听一听，再自己读一遍');
  }
  function play(buffer, start, duration, label, done) {
    status(label, true);
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = () => { source = null; done(); };
    source.start(0, start, duration);
  }
  async function listen(mode) {
    stop();
    const id = token;
    const {book, episode, page, i} = items[pos];
    const finish = () => status('播放完毕');
    const mine = () => play(take, 0, take.duration, '正在听我的录音', finish);
    status('准备播放…', true);
    try {
      ctx ||= new AudioContext();
      await ctx.resume();
      if (id !== token) return;
      if (mode === 'take') return mine();
      if (!original) {
        const file = await ShelfStorage.getAsset(db, book.generation, episode.pageAudio[page], book.episodeAssets[episode.id]);
        const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
        if (id !== token) return;
        original = buffer;
      }
      const {start,end} = ShelfCore.clipBounds(episode.pageSentences[page], i);
      if (start >= original.duration) throw Error('时间轴超出音频');
      let round = 0;
      function demo() {
        round++;
        play(original, start, Math.min(end,original.duration)-start,
          mode === 'repeat' ? '正在听原音 · ' + round + ' / 3' : '正在听原音', () => {
            if (mode === 'repeat' && round < 3) timeout = setTimeout(demo, 800);
            else if (mode === 'compare') mine();
            else finish();
          });
      }
      demo();
    } catch { if (id === token) status('播放失败，请重试或检查教材音频'); }
  }
  async function record() {
    stop();
    const id = token;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return status('请用支持录音的浏览器通过 HTTPS 打开');
    status('请允许使用麦克风', true);
    try {
      ctx ||= new AudioContext();
      await ctx.resume();
      if (id !== token) return;
      const mic = await navigator.mediaDevices.getUserMedia({audio:true});
      if (id !== token) { mic.getTracks().forEach(track => track.stop()); return; }
      stream = mic;
      recorder = new MediaRecorder(mic);
      const chunks = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      recorder.onerror = () => { if (id === token) { stop(); status('录音中断，请重试'); } };
      recorder.onstop = async () => {
        if (id !== token) return;
        releaseMic();
        status('正在准备录音…', true);
        try {
          const buffer = await ctx.decodeAudioData(await new Blob(chunks).arrayBuffer());
          if (id !== token) return;
          take = buffer;
          status('录好了！点「原音 → 录音」听对比');
          find('[data-record]').textContent = '● 重新录音';
        } catch { if (id === token) status('录音无法播放，请重新录制'); }
      };
      recorder.start();
      take = null;
      status('● 正在录音，读完点停止', true);
      timeout = setTimeout(() => recorder.stop(), 60000);
    } catch (error) {
      if (id !== token) return;
      releaseMic();
      status(error.name === 'NotAllowedError' ? '未获麦克风权限，请在浏览器网站设置中允许后重试' : '麦克风不可用，请检查设备后重试');
    }
  }
  function hide() { if (document.hidden && items.length) stop(); }
  document.addEventListener('visibilitychange', hide);
  dialog.onclose = () => {
    document.removeEventListener('visibilitychange', hide);
    if (items.length) stop();
    ctx?.close();
    dialog.remove();
  };
  dialog.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if ('close' in d) return dialog.close();
    if ('record' in d) return record();
    if ('stop' in d) {
      if (recorder?.state !== 'recording') return stop();
      clearTimeout(timeout);
      recorder.stop();
      return;
    }
    if ('repeat' in d) return listen('repeat');
    if ('original' in d || 'take' in d) return listen('compare' in d ? 'compare' : 'take' in d ? 'take' : 'original');
    stop();
    take = original = null;
    const item = items[pos];
    if ('page' in d) { dialog.close(); return renderReader(item.book,item.episode,false,0,item); }
    if ('done' in d) {
      if (!toggleLine(item.key)) return status('移除失败，请重试');
      items.splice(pos,1);
      pos = Math.max(0,Math.min(pos,items.length-1));
    } else if ('random' in d) pos = (pos+1+Math.floor(Math.random()*(items.length-1)))%items.length;
    else pos = 'index' in d ? Number(d.index) : pos + ('prev' in d ? -1 : 1);
    render();
    dialog.scrollTop = 0;
  };
  render();
  dialog.showModal();
}
