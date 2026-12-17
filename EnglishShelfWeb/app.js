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
async function refresh() {
  books = await ShelfStorage.list(db);
  const valid = reviewItems().map(item => item.key);
  if (valid.length !== savedLines().length) localStorage.setItem(favoritesKey, JSON.stringify(valid));
}
function clearUrls() { activeUrls.forEach(URL.revokeObjectURL); activeUrls = []; }
function urlFor(blob) { const url = URL.createObjectURL(blob); activeUrls.push(url); return url; }
function cover(book) { return `<div class="cover">${book.coverBlob ? `<img src="${urlFor(book.coverBlob)}" alt="">` : `<svg class="cover-mark" viewBox="0 0 36 42" aria-hidden="true"><path fill="currentColor" d="M8 2h20a4 4 0 0 1 4 4v25a4 4 0 0 0 0 7H8a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6Zm0 3a3 3 0 0 0-3 3v21a6 6 0 0 1 3-1h19V5H8Zm0 26a3 3 0 0 0 0 6h20a7 7 0 0 1 0-6H8Z"/></svg><strong>${h(book.title)}</strong>`}</div>`; }
function renderShelf() {
  clearUrls(); document.body.classList.remove('series-view');
  content.innerHTML = `<div class="shelf-toolbar"><button class="nav-back review-open">★ 难句</button><h1 class="shelf-title">我的书架</h1><div class="shelf-actions"><button class="nav-back" data-about>关于</button><button class="add-book" data-import aria-label="导入剧集">＋</button></div></div>${books.length ? `<div class="grid">${books.map((book,i) => `<button class="book" data-book="${i}" aria-label="${h(book.title)}，${book.episodes.length} 集">${cover(book)}<h3>${h(book.title)}</h3><p>${book.episodes.length} 集</p></button>`).join('')}</div>` : `<div class="empty"><h2>一起读故事吧！</h2><p>选择教材 ZIP，把第一本书放上书架</p><button class="empty-import" data-import>导入剧集</button></div>`}`;
  content.querySelector('[data-about]').onclick = showAbout;
  queueMicrotask(applyPendingUpdate);
  content.querySelector('.review-open').onclick = () => openPractice();
  content.querySelectorAll('[data-book]').forEach(el => {
    const book = books[Number(el.dataset.book)];
    el.onclick = () => renderSeries(book);
    el.oncontextmenu = async e => { e.preventDefault(); if (!confirm(`删除《${book.title}》及其阅读进度和收藏？`)) return; try { await ShelfStorage.remove(db, book.seriesId); await refresh(); renderShelf(); notify('已删除剧集'); } catch(error) { notify('删除失败：' + error.message); } };
  });
}
function renderSeries(book) {
  clearUrls(); document.body.classList.add('series-view');
  content.innerHTML = `<div class="series-nav"><button class="nav-back" id="back"><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5L8 12L15 19" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>返回</span></button><div class="series-actions"><button class="series-update" id="update-series">更新剧集</button><button class="series-delete" id="delete-series">删除</button></div></div><div class="series-card"><div class="series-top">${cover(book)}<div><h1>${h(book.title)}</h1><p>${book.episodes.length} 集</p></div></div><div class="episodes">${book.episodes.map((ep,i) => `<button class="episode" data-episode="${i}">${ep.coverBlob ? `<img class="episode-cover" loading="lazy" src="${urlFor(ep.coverBlob)}" alt="">` : ''}<span class="episode-info"><small>第 ${i+1} 集</small><strong>${h(ep.title)}</strong></span><span class="episode-progress">${book.progress[ep.id] ? `第 ${book.progress[ep.id]}${book.pageCounts?.[ep.id] ? ` / ${book.pageCounts[ep.id]}` : ''} 页` : '尚未阅读'}</span><span class="row-chevron">›</span></button>`).join('')}</div></div>`;
  content.querySelector('#back').onclick = renderShelf;
  content.querySelector('#update-series').onclick = () => { if (!importing) { updateSeriesId = book.seriesId; fileInput.click(); } };
  content.querySelector('#delete-series').onclick = async () => {
    if (!confirm(`删除《${book.title}》及其阅读进度和收藏？`)) return;
    try { await ShelfStorage.remove(db, book.seriesId); await refresh(); renderShelf(); notify('已删除剧集'); }
    catch(error) { notify('删除失败：' + error.message); }
  };
  content.querySelectorAll('[data-episode]').forEach(el => el.onclick = () => renderReader(book, book.episodes[Number(el.dataset.episode)]));
}
async function renderReader(book, episode, autoplay = false, timer = 0, target = null) {
  clearUrls();
  if (book.formatVersion !== 2) return notify('请点「更新剧集」，导入带逐句时间轴的新版教材');
  const frame = document.createElement('iframe');
  frame.title = '英语阅读器';
  const index = book.episodes.indexOf(episode);
  let pdf;
  function close(action) {
    frame.remove();
    pdf?.destroy();
    action();
  }
  frame.reader = {
    target,
    saved: (page, i) => savedLines().includes(lineKey(book, episode, page, i)),
    toggleLine: (page, i) => toggleLine(lineKey(book, episode, page, i)),
    clipBounds: ShelfCore.clipBounds,
    record: (page, i) => openPractice({book, episode, page, i}),
    title: h(episode.title), series: h(book.title), number: index + 1,
    cover: episode.coverBlob ? urlFor(episode.coverBlob) : book.coverBlob && urlFor(book.coverBlob),
    episode, autoplay, timer, hasNext: index + 1 < book.episodes.length,
    directory: () => close(() => {
      renderSeries(book);
      const row = content.querySelectorAll('[data-episode]')[index];
      row.setAttribute('aria-current', 'true');
      row.scrollIntoView({block:'center'});
    }),
    next: remaining => close(() => renderReader(book, book.episodes[index + 1], true, remaining)),
    async open() {
      const pdfjs = await window.pdfReady;
      const assets = book.episodeAssets?.[episode.id];
      if (!assets) throw Error('请重新导入教材以使用按集存储格式');
      const bundle = await ShelfStorage.getAsset(db,book.generation,assets[episode.pdf][0]);
      const read = path => ShelfStorage.getAsset(db,book.generation,path,assets,bundle);
      const file = await read(episode.pdf);
      if (!frame.isConnected) return;
      pdf = await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),ownerDocument:frame.contentDocument,useSystemFonts:true}).promise;
      if (!frame.isConnected) { pdf.destroy(); return; }
      return {pdf, read, page: target ? target.page : autoplay ? 1 : Math.min(book.progress[episode.id] || 1, pdf.numPages)};
    },
    progress(page) {
      book.progress[episode.id] = page;
      (book.pageCounts ||= {})[episode.id] = pdf.numPages;
      ShelfStorage.saveProgress(db,book.seriesId,episode.id,page,pdf.numPages)
        .catch(error => notify('保存进度失败：' + error.message));
    }
  };
  frame.srcdoc = readerHTML;
  content.replaceChildren(frame);
  frame.focus();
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
  total = groups.reduce((sum,group) => sum + group.paths.length + (group.episode.cover ? 1 : 0), manifest.cover ? 1 : 0);
  const generation = crypto.randomUUID(); let committed = false, coverBlob;
  try {
    const episodeAssets = Object.create(null);
    async function readCover(path) {
      stage = '读取封面 ' + path; stageType = 'read'; stageStarted = Date.now();
      try {
        const bytes = await (await ShelfCore.readEntry(file,entries.get(path))).arrayBuffer();
        const blob = new Blob([bytes], {type:/\.png$/i.test(path) ? 'image/png' : 'image/jpeg'});
        const image = new Image();
        image.src = URL.createObjectURL(blob);
        try { await image.decode(); }
        catch { throw Error('封面无法显示：' + path); }
        finally { URL.revokeObjectURL(image.src); }
        index++;
        return blob;
      } finally { readMs += Date.now() - stageStarted; stageType = ''; }
    }
    delete manifest.coverBlob;
    if (manifest.cover) coverBlob = await readCover(manifest.cover);
    for (const group of groups) {
      delete group.episode.coverBlob;
      if (group.episode.cover) group.episode.coverBlob = await readCover(group.episode.cover);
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
