function initialPreferences() {
  const old = JSON.parse(localStorage.getItem('EnglishShelf.preferences.v12') || 'null');
  const prefs = old?.prefs;
  const fav = JSON.parse(localStorage.getItem('EnglishShelf.sentences.v1') || '[]').map((k) =>
    encodeURIComponent(k).replaceAll("'", '%27'),
  );
  const cfg = { ...defaults };
  if (prefs) {
    const follow = prefs[2];
    Object.assign(cfg, {
      unit: follow.unit ? 0 : 1,
      count: follow.count,
      factor: follow.factor,
      echo: !!follow.echo,
      next: !!follow.next,
      repeat: prefs[3].count < 0 ? 999 : prefs[3].count,
      repeatNext: !!prefs[3].next,
      listen: prefs[4].count,
      continuous: !!prefs[4].chain,
    });
  }
  const playback = Array.from({ length: 5 }, (_, m) => ({
    speed: prefs?.[m].speed ?? 1,
    gap: prefs?.[m].gap ?? 1,
    chain: !!prefs?.[m].chain,
  }));
  return { cfg, playback, mode: old?.m ?? 0, fav, done: [], sort: 0 };
}

async function refresh() {
  books = await ShelfStorage.list(db);
  activeUrls.forEach(URL.revokeObjectURL);
  activeUrls = [];
  titles = books.map((book) => h(book.title));
  covers = books.map((book) => {
    if (!book.coverBlob) return '';
    const url = URL.createObjectURL(book.coverBlob);
    activeUrls.push(url);
    return url;
  });
  names = books.map((book) => book.episodes.map((e) => h(e.title)));
  lines = [];
  locations.clear();
  bufferCache = {};
  filter = -1;
  S.progress = {};
  S.last = null;
  let latest = -1;
  eps = books.map((book, a) =>
    book.episodes.map((ep, e) => {
      locations.set(JSON.stringify([book.seriesId, ep.id]), [a, e]);
      const count =
        book.pageCounts?.[ep.id] ||
        Object.keys(ep.pageOrientation || {}).length ||
        Math.max(1, ...Object.keys(ep.pageAudio));
      const pages = Array.from({ length: count }, (_, p) => lines.push(ep.pageSentences?.[p + 1] || []) - 1);
      if (book.progress[ep.id]) {
        const record = book.details[ep.id],
          p = Math.min(count, record.page) - 1;
        const i = Math.max(0, Math.min(record.sentence || 0, lines[pages[p]].length - 1));
        const r = (S.progress[a] ||= {});
        r[e] = { p, i, end: record.completed };
        const time = record.time || 0;
        if (!r.last || time > r.time) {
          r.last = [e, p, i];
          r.time = time;
        }
        if (time > latest) {
          latest = time;
          S.last = [a, e, p, i];
        }
      }
      return pages;
    }),
  );
  S.fav = S.fav.filter((k) => item(k));
  S.done = S.done.filter((k) => fav(k));
  clips = await ShelfStorage.loadTakes(db, (k) => !!item(k));
  save();
}
function renderSeries(book) {
  openSeries(books.indexOf(book));
}
function renderShelf() {
  route('home');
}

let pdfHandle,
  drawId = 0,
  renderJob,
  canvas;
function releasePDF() {
  drawId++;
  renderJob?.cancel();
  pdfHandle?.doc?.destroy();
  pdfHandle = canvas = null;
}
async function displayPDF() {
  if (mode === 4) {
    drawId++;
    renderJob?.cancel();
    return;
  }
  const box = q('.paper'),
    book = books[B],
    ep = book.episodes[E],
    p = P;
  if (pdfHandle?.ep !== ep) {
    releasePDF();
    const handle = (pdfHandle = { ep });
    handle.ready = (async () => {
      const pdfjs = await window.pdfReady;
      const file = await ShelfStorage.getAsset(db, book.generation, ep.pdf, book.episodeAssets[ep.id]);
      const doc = await pdfjs.getDocument({
        data: new Uint8Array(await file.arrayBuffer()),
        useSystemFonts: true,
      }).promise;
      if (handle !== pdfHandle) {
        doc.destroy();
        return;
      }
      handle.doc = doc;
      return doc;
    })();
  }
  const ticket = ++drawId;
  function show() {
    q('#study').classList.toggle('portrait', canvas.height > canvas.width);
    box.style.aspectRatio = canvas.width + '/' + canvas.height;
    box.style.width = 'min(100cqw,' + (100 * canvas.width) / canvas.height + 'cqh)';
    box.replaceChildren(canvas);
  }
  if (canvas?.pageNumber === p) {
    show();
    return;
  }
  renderJob?.cancel();
  try {
    const doc = await pdfHandle.ready;
    if (ticket !== drawId || !doc) return;
    const pages = eps[B][E];
    if (doc.numPages !== pages.length) {
      while (pages.length < doc.numPages) pages.push(lines.push([]) - 1);
      pages.length = doc.numPages;
      P = Math.min(P, pages.length - 1);
      I = 0;
      remember();
      paint();
      return;
    }
    const sheet = await doc.getPage(p + 1);
    if (ticket !== drawId) return;
    const size = sheet.getViewport({ scale: 1 });
    const viewport = sheet.getViewport({ scale: Math.min(3, 2400 / Math.max(size.width, size.height)) });
    const target = document.createElement('canvas');
    target.width = viewport.width;
    target.height = viewport.height;
    target.pageNumber = p;
    renderJob = sheet.render({ canvasContext: target.getContext('2d'), viewport });
    await renderJob.promise;
    if (ticket !== drawId) return;
    canvas = target;
    show();
  } catch (err) {
    if (ticket !== drawId) return;
    releasePDF();
    box.textContent = '教材加载失败，点击重试';
    box.onclick = paint;
  }
}

function sentenceKey(a, e, p, i) {
  const book = books[a],
    ep = book.episodes[e];
  return encodeURIComponent(
    JSON.stringify([book.seriesId, ep.id, p + 1, i, ep.pageSentences?.[p + 1]?.[i]?.text]),
  ).replaceAll("'", '%27');
}
function item(k) {
  const [series, episode, num, i, text] = JSON.parse(decodeURIComponent(k));
  const loc = locations.get(JSON.stringify([series, episode]));
  if (!loc) return null;
  const [a, e] = loc,
    p = num - 1,
    r = books[a].episodes[e].pageSentences?.[num]?.[i];
  if (text != null && r?.text !== text) return null;
  return { ...r, a, e, p, i, k, text: h(text ?? '') };
}
