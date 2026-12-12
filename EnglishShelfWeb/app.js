const content = document.querySelector('#content'), fileInput = document.querySelector('#file');
let db, books = [], activeUrls = [], updateSeriesId = null, importing = false, lastImportDetail = '';
const escapeHTML = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const h = escapeHTML;
function notify(message) { const toast = document.querySelector('#toast'); toast.textContent = message; toast.style.display = 'block'; clearTimeout(notify.timer); notify.timer = setTimeout(() => toast.style.display = 'none', 4500); }
function setImportStatus(message, done = 0, total = 0, closable = false, detail = '') {
  const panel = document.querySelector('#import-status');
  panel.hidden = false;
  panel.querySelector('.import-message').textContent = message;
  panel.querySelector('.import-detail').textContent = detail || (closable ? '请检查设备剩余空间及教材包，然后重试。' : '请保持页面打开，导入大文件可能需要几分钟。');
  const progress = panel.querySelector('progress');
  progress.hidden = !total;
  if (total) { progress.max = total; progress.value = done; }
  panel.querySelector('.import-close').hidden = !closable;
}
function hideImportStatus() { document.querySelector('#import-status').hidden = true; }
document.querySelector('#import-status .import-close').onclick = hideImportStatus;
async function refresh() { books = await ShelfStorage.list(db); }
function clearUrls() { activeUrls.forEach(URL.revokeObjectURL); activeUrls = []; }
function urlFor(blob) { const url = URL.createObjectURL(blob); activeUrls.push(url); return url; }
function cover(book) { return `<div class="cover">${book.coverBlob ? `<img src="${urlFor(book.coverBlob)}" alt="">` : `<svg class="cover-mark" viewBox="0 0 36 42" aria-hidden="true"><path fill="currentColor" d="M8 2h20a4 4 0 0 1 4 4v25a4 4 0 0 0 0 7H8a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6Zm0 3a3 3 0 0 0-3 3v21a6 6 0 0 1 3-1h19V5H8Zm0 26a3 3 0 0 0 0 6h20a7 7 0 0 1 0-6H8Z"/></svg><strong>${h(book.title)}</strong>`}</div>`; }
function renderShelf() {
  clearUrls(); document.body.classList.remove('series-view');
  content.innerHTML = `<div class="shelf-toolbar"><button class="add-book" data-import aria-label="导入剧集">＋</button></div><h1 class="shelf-title">我的书架</h1>${books.length ? `<div class="grid">${books.map((book,i) => `<button class="book" data-book="${i}" aria-label="${h(book.title)}，${book.episodes.length} 集">${cover(book)}<h3>${h(book.title)}</h3><p>${book.episodes.length} 集</p></button>`).join('')}</div>` : `<div class="empty"><div class="empty-icon">▤</div><h2>还没有导入剧集</h2><p>选择一个教材 ZIP 包开始阅读</p><button class="empty-import" data-import>导入剧集</button></div>`}`;
  content.querySelectorAll('[data-book]').forEach(el => {
    const book = books[Number(el.dataset.book)];
    el.onclick = () => renderSeries(book);
    el.oncontextmenu = async e => { e.preventDefault(); if (!confirm(`删除《${book.title}》及其阅读进度？`)) return; try { await ShelfStorage.remove(db, book.seriesId); await refresh(); renderShelf(); notify('已删除剧集'); } catch(error) { notify('删除失败：' + error.message); } };
  });
}
function renderSeries(book) {
  clearUrls(); document.body.classList.add('series-view');
  content.innerHTML = `<div class="series-nav"><button class="nav-back" id="back"><span class="chevron">‹</span> 我的书架</button><strong>${h(book.title)}</strong><div class="series-actions"><button class="series-update" id="update-series">更新剧集</button><button class="series-delete" id="delete-series">删除</button></div></div><div class="series-card"><div class="series-top">${cover(book)}<div><h1>${h(book.title)}</h1><p>${book.episodes.length} 集</p></div></div><div class="episodes">${book.episodes.map((ep,i) => `<button class="episode" data-episode="${i}"><span class="episode-info"><small>第 ${i+1} 集</small><strong>${h(ep.title)}</strong></span><span class="episode-progress">${book.progress[ep.id] ? `第 ${book.progress[ep.id]}${book.pageCounts?.[ep.id] ? ` / ${book.pageCounts[ep.id]}` : ''} 页` : '尚未阅读'}</span><span class="row-chevron">›</span></button>`).join('')}</div></div>`;
  content.querySelector('#back').onclick = renderShelf;
  content.querySelector('#update-series').onclick = () => { if (!importing) { updateSeriesId = book.seriesId; fileInput.click(); } };
  content.querySelector('#delete-series').onclick = async () => {
    if (!confirm(`删除《${book.title}》及其阅读进度？`)) return;
    try { await ShelfStorage.remove(db, book.seriesId); await refresh(); renderShelf(); notify('已删除剧集'); }
    catch(error) { notify('删除失败：' + error.message); }
  };
  content.querySelectorAll('[data-episode]').forEach(el => el.onclick = () => renderReader(book, book.episodes[Number(el.dataset.episode)]));
}
async function renderReader(book, episode) {
  clearUrls();
  content.innerHTML = `<div class="reading-nav"><button class="reader-back" aria-label="返回分集"><span class="chevron">‹</span><span>${h(book.title)}</span></button><strong class="reader-title">${h(episode.title)}</strong><div class="reader-actions"><span class="reader-page-count">– / –</span><button class="reader-audio" aria-label="播放本页音频" disabled>▶</button></div></div><div class="reading-page" tabindex="0" aria-label="阅读页：左右滑动翻页，轻点播放或暂停音频，长按返回"><canvas></canvas><div class="reader-message" role="status">正在打开教材…</div><audio></audio></div>`;
  document.body.classList.add('reading');
  const surface = content.querySelector('.reading-page'), canvas = surface.querySelector('canvas'), audio = surface.querySelector('audio'), message = surface.querySelector('.reader-message');
  const pageCount = content.querySelector('.reader-page-count'), audioButton = content.querySelector('.reader-audio');
  let page = book.progress[episode.id] || 1, episodeBlob, documentPDF, renderTask, currentAudioUrl, audioVersion = 0, renderVersion = 0, closed = false, startTouch, holdTimer, held = false, messageTimer, resizeFrame;
  function say(text) { message.textContent = text; message.classList.add('visible'); clearTimeout(messageTimer); messageTimer = setTimeout(() => message.classList.remove('visible'), 2200); }
  function closeReader() { if (closed) return; closed = true; clearTimeout(holdTimer); clearTimeout(messageTimer); resizeObserver.disconnect(); cancelAnimationFrame(resizeFrame); window.removeEventListener('resize', resize); window.removeEventListener('keydown', keydown); audio.pause(); episodeBlob = null; if (currentAudioUrl) URL.revokeObjectURL(currentAudioUrl); if (renderTask) renderTask.cancel(); document.body.classList.remove('reading'); if (documentPDF) documentPDF.destroy(); renderSeries(book); }
  async function drawPage() {
    const version = ++renderVersion;
    if (renderTask) { renderTask.cancel(); try { await renderTask.promise; } catch (error) { if (error.name !== 'RenderingCancelledException') throw error; } }
    const pdfPage = await documentPDF.getPage(page);
    if (closed || version !== renderVersion) return;
    const natural = pdfPage.getViewport({scale: 1});
    const style = getComputedStyle(surface);
    const width = surface.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = surface.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const scale = Math.min(width / natural.width, height / natural.height);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = pdfPage.getViewport({scale: scale * ratio});
    canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
    canvas.style.width = `${viewport.width / ratio}px`; canvas.style.height = `${viewport.height / ratio}px`;
    renderTask = pdfPage.render({canvasContext: canvas.getContext('2d'), viewport});
    try { await renderTask.promise; } catch (error) { if (error.name !== 'RenderingCancelledException') throw error; }
  }
  function updateToolbar() {
    pageCount.textContent = documentPDF ? `第 ${page} / ${documentPDF.numPages} 页` : '– / –';
    audioButton.disabled = !documentPDF || !episode.pageAudio[String(page)];
    audioButton.textContent = audio.paused ? '♫' : '❚❚';
    audioButton.setAttribute('aria-label', audio.paused ? '播放本页音频' : '暂停本页音频');
  }
  content.querySelector('.reader-back').onclick = closeReader;
  audioButton.onclick = toggleAudio;
  audio.addEventListener('play', updateToolbar); audio.addEventListener('pause', updateToolbar); audio.addEventListener('ended', updateToolbar);
  function changePage(delta) {
    if (!documentPDF) return;
    const next = Math.min(documentPDF.numPages, Math.max(1, page + delta));
    if (next === page) return;
    page = next; prepareAudio();
    updateToolbar();
    book.progress[episode.id] = page;
    ShelfStorage.saveProgress(db,book.seriesId,episode.id,page,documentPDF.numPages).catch(e => say('保存进度失败：' + e.message));
    drawPage().catch(e => say('页面显示失败：' + e.message));
  }
  async function prepareAudio() {
    const version = ++audioVersion;
    audio.pause(); audio.removeAttribute('src'); audio.load();
    if (currentAudioUrl) { URL.revokeObjectURL(currentAudioUrl); currentAudioUrl = null; }
    const path = episode.pageAudio[String(page)];
    if (!path) return;
    try {
      const blob = await ShelfStorage.getAsset(db,book.generation,path,book.episodeAssets[episode.id],episodeBlob);
      if (closed || version !== audioVersion) return;
      if (!blob) throw Error('音频文件不存在');
      currentAudioUrl = URL.createObjectURL(new Blob([blob],{type:'audio/mpeg'})); audio.src = currentAudioUrl;
    } catch(error) { if (!closed && version === audioVersion) say('音频加载失败：' + error.message); }
  }
  function toggleAudio() {
    if (!episode.pageAudio[String(page)]) { say('本页没有音频'); return; }
    if (!audio.paused) { audio.pause(); return; }
    if (!currentAudioUrl) { say('音频正在准备，请稍后轻点'); return; }
    audio.play().catch(e => say('音频无法播放：' + e.message));
  }
  function resize() { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(() => { if (documentPDF && !closed) drawPage().catch(e => say('页面显示失败：' + e.message)); }); }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(surface);
  function keydown(e) { if (e.key === 'ArrowLeft') changePage(-1); else if (e.key === 'ArrowRight') changePage(1); else if (e.key === 'Escape') closeReader(); else if (e.key === ' ') { e.preventDefault(); toggleAudio(); } }
  surface.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { startTouch = null; clearTimeout(holdTimer); return; }
    const touch = e.touches[0]; startTouch = {x:touch.clientX,y:touch.clientY}; held = false;
    holdTimer = setTimeout(() => { held = true; closeReader(); }, 700);
  }, {passive:true});
  surface.addEventListener('touchmove', e => { if (!startTouch || e.touches.length !== 1 || Math.hypot(e.touches[0].clientX - startTouch.x, e.touches[0].clientY - startTouch.y) > 12) clearTimeout(holdTimer); }, {passive:true});
  surface.addEventListener('touchend', e => {
    clearTimeout(holdTimer); if (!startTouch || held || closed) return;
    const touch = e.changedTouches[0], direction = ShelfCore.swipeDirection(startTouch.x, startTouch.y, touch.clientX, touch.clientY);
    if (direction) changePage(direction); else if (Math.hypot(touch.clientX - startTouch.x, touch.clientY - startTouch.y) < 12) toggleAudio();
    startTouch = null;
  });
  surface.addEventListener('touchcancel', () => { clearTimeout(holdTimer); startTouch = null; });
  surface.addEventListener('click', e => { if (e.detail && !('ontouchstart' in window)) toggleAudio(); });
  window.addEventListener('resize', resize); window.addEventListener('keydown', keydown);
  try {
    const pdfjs = await window.pdfReady;
    if (!book.episodeAssets) throw Error('请重新导入教材以使用新的按集存储格式');
    const episodeIndex = book.episodeAssets[episode.id];
    episodeBlob = await ShelfStorage.getAsset(db,book.generation,episodeIndex[episode.pdf][0]);
    if (closed) { episodeBlob = null; return; }
    const pdfBlob = await ShelfStorage.getAsset(db,book.generation,episode.pdf,episodeIndex,episodeBlob);
    if (!pdfBlob) throw Error('PDF 文件不存在');
    documentPDF = await pdfjs.getDocument({data: new Uint8Array(await pdfBlob.arrayBuffer()), useSystemFonts:true}).promise;
    if (closed) { documentPDF.destroy(); return; }
    page = Math.min(Math.max(1, page), documentPDF.numPages);
    updateToolbar();
    book.progress[episode.id] = page;
    (book.pageCounts ||= {})[episode.id] = documentPDF.numPages;
    await ShelfStorage.saveProgress(db,book.seriesId,episode.id,page,documentPDF.numPages);
    prepareAudio();
    await drawPage();
    say('左右滑动翻页 · 轻点播放 · 长按返回');
  } catch (error) { say('无法打开 PDF：' + error.message + '。长按返回'); }
}
async function importBook(file, expectedSeriesId = null) {
  const started = Date.now(); let readMs = 0, writeMs = 0, index = 0, total = 0;
  let stage = '读取教材目录', stageStarted = started, stageType = '';
  lastImportDetail = '';
  const detail = () => { const now = Date.now(), pending = now - stageStarted;
    return `已用 ${((now-started)/1000).toFixed(1)} 秒 · 读取准备 ${((readMs+(stageType==='read'?pending:0))/1000).toFixed(1)} 秒 · 数据库写入 ${((writeMs+(stageType==='write'?pending:0))/1000).toFixed(1)} 秒（可能包含文件实际读取） · 当前${stage} ${(pending/1000).toFixed(1)} 秒`;
  };
  const timer = setInterval(() => { lastImportDetail = detail(); setImportStatus(`正在${stage}…`, index, total, false, lastImportDetail); }, 1000);
  try {
  setImportStatus('正在读取教材目录…');
  const entries = await ShelfCore.readZip(file);
  if (!entries.has('manifest.json')) throw Error('ZIP 根目录缺少 manifest.json');
  const manifest = ShelfCore.validateManifest(JSON.parse(await (await ShelfCore.readEntry(file,entries.get('manifest.json'))).text()),entries);
  if (expectedSeriesId && manifest.seriesId !== expectedSeriesId) throw Error('所选教材包不属于当前剧集，请选择对应的更新包');
  const existing = books.find(book => book.seriesId === manifest.seriesId);
  if (existing && !confirm(`《${manifest.title}》已存在，替换教材并保留对应分集的阅读进度？`)) return;
  const groups = manifest.episodes.map(ep => ({episode:ep, paths:[...new Set([ep.pdf,...Object.values(ep.pageAudio)])]}));
  total = groups.reduce((sum,group) => sum + group.paths.length, manifest.cover ? 1 : 0);
  const generation = crypto.randomUUID(); let committed = false, coverBlob;
  try {
    const episodeAssets = Object.create(null);
    if (manifest.cover) {
      stage = '读取封面'; stageType = 'read'; stageStarted = Date.now();
      try { coverBlob = new Blob([await (await ShelfCore.readEntry(file,entries.get(manifest.cover))).arrayBuffer()]); } finally { readMs += Date.now() - stageStarted; stageType = ''; }
      index++;
    }
    for (const group of groups) {
      const batch = [];
      for (const path of group.paths) {
        stage = `读取第 ${manifest.episodes.indexOf(group.episode)+1} 集文件 ${batch.length+1} / ${group.paths.length}`;
        stageType = 'read'; stageStarted = Date.now();
        let blob;
        try { blob = new Blob([await (await ShelfCore.readEntry(file,entries.get(path))).arrayBuffer()]); } finally { readMs += Date.now() - stageStarted; stageType = ''; }
        batch.push({path,blob});
      }
      stage = `数据库写入第 ${manifest.episodes.indexOf(group.episode)+1} / ${groups.length} 集`;
      stageType = 'write'; stageStarted = Date.now();
      setImportStatus(`正在${stage}…`, index, total, false, detail());
      try { episodeAssets[group.episode.id] = await ShelfStorage.putAssets(db,generation,batch,'episode:' + group.episode.id); }
      finally { writeMs += Date.now() - stageStarted; stageType = ''; }
      index += batch.length;
      lastImportDetail = detail();
      setImportStatus(`正在导入教材 ${index} / ${total}…`, index, total, false, lastImportDetail);
    }
    manifest.episodeAssets = episodeAssets;
    if (coverBlob) manifest.coverBlob = coverBlob;
    stage = '完成导入'; stageStarted = Date.now();
    setImportStatus('正在完成导入，请稍候…', total, total);
    await ShelfStorage.commit(db,manifest,generation); committed = true;
  } catch(error) {
    if (!committed) { stage = `清理临时文件（导入失败：${error.name}: ${error.message}）`; stageStarted = Date.now(); lastImportDetail = detail(); setImportStatus(`正在${stage}…`, 0, 0, false, lastImportDetail); try { await ShelfStorage.deleteGeneration(db,generation); } catch (cleanupError) { throw new Error(`导入失败：${error.name}: ${error.message}；清理失败：${cleanupError.name}: ${cleanupError.message}`); } }
    throw error;
  }
  let cleanupError;
  if (existing) { try { await ShelfStorage.deleteGeneration(db,existing.generation); } catch(error) { cleanupError = error; } }
  await refresh(); renderSeries(books.find(item => item.seriesId === manifest.seriesId));
  lastImportDetail = detail();
  setImportStatus(cleanupError ? '教材已导入，但旧文件清理失败：' + cleanupError.message : '教材导入完成', total, total, true, lastImportDetail);
  return true;
  } finally { clearInterval(timer); }
}
document.addEventListener('click', e => { if (e.target.closest('[data-import]') && !importing) { updateSeriesId = null; fileInput.click(); } });
fileInput.onchange = async () => { const file = fileInput.files[0], expectedSeriesId = updateSeriesId; fileInput.value = ''; updateSeriesId = null; if (!file || importing) return; importing = true; let finished = false, failed = false; try { finished = await importBook(file, expectedSeriesId); } catch(e) { failed = true; setImportStatus('导入失败：' + (e.message || e.name), 0, 0, true, lastImportDetail); } finally { importing = false; if (!failed && !finished) hideImportStatus(); } };
(async () => { try { db = await ShelfStorage.open(); await ShelfStorage.migrate(db,title => notify('正在转换已有教材：' + title)); await refresh(); renderShelf(); } catch(e) { content.textContent = '无法打开或转换本地书架，原有教材未被删除：' + e.message; } })();
if (location.protocol === 'http:' || location.protocol === 'https:') {
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.addEventListener('controllerchange', () => notify('应用更新已准备好，请重新打开以使用新版本'));
    navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => {
      if (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone) notify('离线资源已准备好，可以关闭服务并离线使用');
      else notify('离线资源已准备好，可通过 Safari 分享菜单添加到主屏幕');
    }).catch(error => notify('离线准备失败：' + error.message));
  } else {
    notify('离线安装需要 HTTPS 地址；当前网页无法准备离线缓存');
  }
}
