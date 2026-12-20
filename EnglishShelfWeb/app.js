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
  if (existing?.formatVersion === 4 && (manifest.formatVersion !== 4 || manifest.packageVersion < existing.packageVersion))
    throw Error('所选教材版本较旧，已保留当前教材');
  manifest.bytes=file.size;
  const estimate=await globalThis.navigator?.storage?.estimate?.();
  if(estimate?.quota && [...entries.values()].reduce((n,e)=>n+e.unpacked,0)>estimate.quota-estimate.usage)throw Error('剩余空间不足，请清理后重试');
  if(existing){
    const old=new Map(existing.episodes.map(e=>[e.id,e]))
    let added=0,changed=0
    for(const ep of manifest.episodes){
      if(!old.has(ep.id))added++
      else if(JSON.stringify(old.get(ep.id).pageSentences)!==JSON.stringify(ep.pageSentences)||old.get(ep.id).title!==ep.title)changed++
      old.delete(ep.id)
    }
    const version = book => book.formatVersion === 4 ? 'v4 第 '+book.packageVersion+' 版' : 'v'+book.formatVersion;
    if(!confirm(`更新《${manifest.title}》？${version(existing)} → ${version(manifest)}。新增 ${added} 集，标题或句子变化 ${changed} 集，移除 ${old.size} 集。无法匹配的收藏和录音保留待关联。`))return
  }
  const groups = manifest.episodes.map(ep => ({episode:ep, paths:[...new Set([ep.pdf,...Object.values(ep.pageAudio)])]}));
  total = groups.reduce((sum,group) => sum + group.paths.length + (group.episode.cover ? 1 : 0), manifest.cover ? 1 : 0);
  manifest.importedAt = Date.now();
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
(async () => { try { db = await ShelfStorage.open(); await ShelfStorage.migrate(db,title => notify('正在转换已有教材：' + title)); await loadLearning(); await refresh(); renderShelf(); } catch(e) { content.textContent = '无法打开或转换本地书架，原有教材未被删除：' + e.message; } })();
