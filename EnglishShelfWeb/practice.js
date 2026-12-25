const q = (s) => document.querySelector(s),
  root = q('#content'),
  dlg = document.body.appendChild(document.createElement('dialog')),
  paths = {
    book: 'M12 6Q7 2 2 5V20Q7 17 12 21Q17 17 22 20V5Q17 2 12 6V21',
    star: 'M12 2L15 9L22 10L17 15L18 22L12 18L6 22L7 15L2 10L9 9Z',
    gear: 'M3 6H8M12 6H21M3 12H14M18 12H21M3 18H6M10 18H21M8 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M14 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M6 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1 -6 0ZM5 11A7 7 0 0 0 19 11M12 18V22M9 22H15',
    back: 'M15 4L7 12L15 20',
    next: 'M9 4L17 12L9 20',
    play: 'M6 3L21 12L6 21Z',
    pause: 'M7 5H9V19H7ZM15 5H17V19H15Z',
    plus: 'M12 4V20M4 12H20',
    more: 'M4 12h.1M12 12h.1M20 12h.1',
    repeat: 'M5 7A9 9 0 1 1 3 14M5 2V8H11',
    done: 'M4 12L10 18L21 5',
    stop: 'M5 5H19V19H5Z',
    sound: 'M3 9H7L12 4V20L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
    heart: 'M12 21Q-4 10 4 4Q8 1 12 6Q16 1 20 4Q28 10 12 21',
    bars: 'M3 10V14M8 5V19M13 2V22M18 7V17M22 10V14',
    clock: 'M12 3A9 9 0 1 1 11.99 3M12 7V12L16 14',
  };
function icon(k, fill = false) {
  return k
    ? `<svg class="ico" viewBox="0 0 24 24" fill="${fill || ['play', 'pause', 'stop'].includes(k) ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="${k == 'more' ? 4 : 1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
    : '';
}
function b(t, fn, c = '', k = '', a = '', fill = false) {
  return `<button class="${c}" onclick="${fn}" aria-label="${a || t}" ${fn ? '' : 'disabled'}>${icon(k, fill)}${t}</button>`;
}
const bar = (a, z, c = '') => `<div class="bar ${c}">${a}${z}</div>`,
  row = (...a) => '<div class="row wrap">' + a.join('') + '</div>',
  card = (t) => '<div class="card">' + t + '</div>',
  label = (t) => '<div class="label">' + t + '</div>',
  sub = (t) => '<small>' + t + '</small>',
  go = (t, f, v = '') =>
    b('<span>' + t + '</span><span class="row sub">' + v + icon('next') + '</span>', f, 'cell', '', t);
function header(t, l = '', r = '', s = '') {
  return `<header><div>${l}</div><div><h1 class="ellipsis">${t}</h1>${sub(s)}</div><div>${r}</div></header>`;
}
const cover = (i, c = '') =>
  `<div class="cover ${c}">${covers[i] ? '<img alt="" src="' + covers[i] + '">' : icon('book')}</div>`;
const key = 'EnglishShelf.learning.04',
  defaults = {
    factor: 1.5,
    count: 1,
    repeat: 3,
    repeatNext: false,
    auto: false,
    compare: false,
    echo: false,
    next: true,
    unit: 0,
    size: 23,
    bg: 0,
    loop: false,
    listen: 1,
    continuous: true,
  };
let S = JSON.parse(localStorage.getItem(key) || 'null') || initialPreferences(),
  C = S.cfg;
let B = 0,
  E = 0,
  P = 0,
  I = 0,
  mode = S.mode,
  view = 'home',
  tab = 0,
  filter = -1,
  sort = 0,
  desc = false,
  search = '',
  notice,
  clips = {},
  queue = [],
  at = 0,
  reviewMode = 0,
  origin = false;
let titles = [],
  names = [],
  covers = [],
  eps = [],
  lines = [],
  locations = new Map();
const page = () => eps[B][E][P],
  id = () => sentenceKey(B, E, P, I);
const cur = () => item(id()),
  fav = (k) => S.fav.includes(k),
  done = (k) => S.done.includes(k);
const modes = ['自主阅读', '自动阅读', '跟读练习', '循环复读', '纯听模式'],
  reviews = ['自主复习', '连续听', '跟读复习', '循环复读'];
function toast(t) {
  let el = q('#toast');
  el.onclick = null;
  el.style.pointerEvents = 'none';
  (dlg.open ? dlg : document.body).append(el);
  el.style.display = 'block';
  el.textContent = t;
  clearTimeout(notice);
  notice = setTimeout(() => (el.textContent = ''), 2300);
}
let settingsPause = null;
function closeSheet() {
  if (dlg.open) {
    const pauseState = settingsPause;
    settingsPause = null;
    dlg.close();
    if (pauseState && pauseState.unit === C.unit && !document.hidden) {
      if (pauseState.resume) toggle();
    } else halt();
  }
  if (q('#toast')) document.body.append(q('#toast'));
  dlg.innerHTML = '';
  if (isStudy()) paint();
}
function sheet(title, body) {
  if (!dlg.open && !settingsPause) {
    halt();
    if (isStudy()) paint();
  }
  document.body.append(q('#toast'));
  dlg.innerHTML = bar('<h3>' + title + '</h3>', b('完成', 'closeSheet()', 'teal')) + body;
  if (!dlg.open) dlg.showModal();
}
dlg.oncancel = (e) => {
  e.preventDefault();
  closeSheet();
};
function nav(n) {
  return (
    '<nav>' +
    ['书架', '练习','学习', '设置']
      .map((t, i) =>
        b(t, `route('${['home', 'list','stats', 'prefs'][i]}')`, n == i ? 'active' : '', ['book', 'star','bars', 'gear'][i]),
      )
      .join('') +
    '</nav>'
  );
}
function route(v) {
  flushTime();halt();
  if (v != 'read'){releasePDF();locked=false}
  if (dlg.open) {
    dlg.close();
    document.body.append(q('#toast'));
  }
  view = v;
  window.scrollTo(0, 0);
  paint();
}
function isStudy() {
  return ['read', 'review'].includes(view);
}
function paint() {
  document.body.style.setProperty('--size', C.size + 'px');
  document.body.style.setProperty('--bg', ['#fffaf0', '#f3f5f8', '#e9f2e8'][C.bg]);
  root.innerHTML = { home, series, list, prefs, stats, cards, read: study, review: study }[view]();
  if (view == 'list') renderList();
  if (view == 'series') q('.search').value = epQuery;
  if(view=='read'){displayPDF();readerTools()}
  applyDisplay();
  if (view == 'home') queueMicrotask(applyPendingUpdate);
}
function home() {
  let [a, e, p, i] = S.last || [];
  let top = header(
    '我的书架',
    '',
    b('', 'importZip()', '', 'plus', '导入教材') + b('', 'manage()', '', 'more', '管理书架'),
  ).replace('<header>', '<header class="shelf-toolbar">');
  if (!books.length)
    return (
      top +
      '<div class="stack empty">' +
      icon('book') +
      '<h2>一起读故事吧</h2>' +
      sub('从设备导入第一本教材') +
      b('导入教材 ZIP', 'importZip()', 'primary', 'plus') +
      '</div>' +
      nav(0)
    );
  return (
    top +
    '<div class="body">' +
    shelfReminder()+
    (S.last
      ? `<div class="hero">${cover(a, 'hero-cover')}<article><b>继续阅读</b><h2>${names[a][e]}</h2><div class="sub">${titles[a]} · 第 ${e + 1} 集</div><div style="max-width:230px"> <progress value="${p + 1}" max="${eps[a][e].length}"></progress>${sub(`第 ${p + 1} / ${eps[a][e].length} 页　·　第 ${i + 1} 句`)}</div>${b('继续阅读', 'resumeBook()', 'primary', 'play')}</article></div>`
      : '') +
    `
${bar('<h2>全部教材</h2>', b(['最近阅读', '导入时间', '书名'][S.sort] + ' ﹀', 'orderBooks()', 'teal'))}<div class="shelf">${titles
      .map((_, i) => i)
      .sort((x, y) =>
        S.sort == 2
          ? titles[x].localeCompare(titles[y], 'zh')
          : S.sort
            ? (books[y].importedAt || 0) - (books[x].importedAt || 0)
            : (S.progress[y]?.time || 0) - (S.progress[x]?.time || 0),
      )
      .map(
        (i) =>
          `<button class="book" onclick="openSeries(${i})">${cover(i)}<strong>${titles[i]}</strong>${sub(eps[i].length + ' 集 · ' + (S.progress[i] ? '阅读中' : '未开始'))}</button>`,
      )
      .join('')}</div></div>` +
    nav(0)
  );
}
function orderBooks() {
  sheet(
    '书架排序',
    card(
      ['最近阅读', '导入时间', '书名']
        .map((t, i) => go(t, `S.sort=${i};save();closeSheet();paint()`, S.sort == i ? '✓' : ''))
        .join(''),
    ),
  );
}
function importZip(index) {
  if (dlg.open) closeSheet();
  updateSeriesId = index == null ? null : books[index].seriesId;
  fileInput.click();
}
function manage() {
  sheet(
    '管理书架',
    card(go('导入教材', 'importZip()') + titles.map((t, i) => go(t, `manageBook(${i})`)).join('')),
  );
}
function manageBook(i) {
  sheet(titles[i], card(go('重置单集进度',`resetEpisode(${i})`)+go('更新教材', `importZip(${i})`, books[i].formatVersion===4?'v4 第 '+books[i].packageVersion+' 版':'v'+books[i].formatVersion) + b('删除教材', `deleteBook(${i})`, 'cell red')));
}
async function deleteBook(i) {
  if (!confirm('删除《' + books[i].title + '》？保留学习数据，重新导入同一教材后恢复。')) return;
  closeSheet();
  try {
    await ShelfStorage.remove(db, books[i].seriesId,true);
    await refresh();
    route('home');
  } catch (e) {
    notify('删除失败：' + e.message);
  }
}
let scrollY0 = 0,
  epQuery = '';
function openSeries(i) {
  B = i;
  epQuery = '';
  desc = false;
  route('series');
  q('.selected')?.scrollIntoView({ block: 'center' });
}
function series() {
  let [e, p, i] = S.progress[B]?.last || [0, 0, 0];
  return (
    header('', b('书架', "route('home')", '', 'back'), b('', 'manageBook(B)', '', 'more', '管理')) +
    `<div class="body narrow"><div class="row" style="gap:24px">${cover(B, 'tiny')}<div><h2>${titles[B]}</h2>${sub('共 ' + eps[B].length + ' 集')}<br>${b(S.progress[B] ? '继续第 ' + (e + 1) + ' 集' : '开始阅读', `enter(${e},${p},${i})`, 'primary', 'play')}</div></div>${bar('<input class="search" placeholder="搜索分集" oninput="epQuery=this.value;showEpisodes()">', b(desc ? '倒序 ↓' : '正序 ↑', "desc=!desc;this.textContent=desc?'倒序 ↓':'正序 ↑';showEpisodes()", 'teal'))}<div class="card" id="episodes">${episodeRows()}</div></div>`
  );
}
function showEpisodes() {
  q('#episodes').innerHTML = episodeRows();
}
function episodeRows() {
  return (
    (desc ? names[B].map((_, i) => i).reverse() : names[B].map((_, i) => i))
      .filter((e) => (names[B][e] + (e + 1)).toLowerCase().includes(epQuery.toLowerCase()))
      .map((e) => {
        let r = S.progress[B]?.[e],
          sel = S.progress[B]?.last?.[0] == e;
        return b(
          `<span class="sub">${String(e + 1).padStart(2, '0')}</span><span class="fill">${names[B][e]}${r ? '<progress max="' + eps[B][e].length + '" value="' + (r.p + 1) + '"></progress>' : ''}</span>${sub(r?.end ? '✓ 已完成' : r ? r.p + 1 + ' / ' + eps[B][e].length + ' 页' : '未开始')}${icon('next')}`,
          `enter(${e},${r?.p || 0},${r?.i || 0})`,
          'cell ' + (sel ? 'selected' : ''),
          '',
          names[B][e],
        );
      })
      .join('') || label('没有匹配的分集')
  );
}
function resumeBook() {
  epQuery = '';
  desc = false;
  [B, E, P, I] = S.last;
  enter(E, P, I);
}
function enter(e, p, i) {
  scrollY0 = scrollY;
  origin = false;
  E = e;
  P = p;
  I = i;
  mode = S.mode;
  route('read');
  remember();
}
function remember(end = false) {
  if (origin || reviewing()) return;
  S.last = [B, E, P, I];
  let r = (S.progress[B] ||= {});
  r.last = [E, P, I];
  r.time = Date.now();
  r[E] = { p: P, i: I, end: end || r[E]?.end };
  const book = books[B],
    ep = book.episodes[E];
  ShelfStorage.saveProgress(db, book.seriesId, ep.id, P + 1, eps[B][E].length, I, r.time, r[E].end).catch(
    () => notify('阅读进度保存失败'),
  );
}
function list() {
  return (
    header('我的练习') + reviewBar()+
    `<div class="body narrow"><div class="seg">${['收藏句子', '我的录音', '已掌握'].map((t, i) => b(t + ' ' + sets(i).length, `halt();tab=${i};search='';paint()`, tab == i ? 'yes' : '')).join('')}</div><input class="search" placeholder="搜索句子或教材" oninput="search=this.value;renderList()"><div class="bar"><select aria-label="筛选教材" onchange="filter=+this.value;renderList()">${['全部教材', ...titles].map((t, i) => `<option value="${i - 1}" ${filter == i - 1 ? 'selected' : ''}>${t}</option>`).join('')}</select>${b(['最近收藏', '最近录音', '教材顺序'][sort] + ' ﹀', 'sort=(sort+1)%3;paint()', 'teal')}</div><div id="rows" class="card"></div><div class="dock">${row(b('随机练习', 'begin(true)', 'soft'), b('开始复习', 'begin(false)', 'primary', 'play'))}</div></div>` +
    nav(1)
  );
}
function sets(t) {
  return t == 1
    ? Object.keys(clips).filter(k=>item(k)).sort((a, b) => clips[b].time - clips[a].time)
    : S.fav.filter((k) => item(k)&&done(k) == (t == 2));
}
function results() {
  return sets(tab)
    .map(item)
    .filter(
      (r) =>
        (filter < 0 || filter == r.a) && (titles[r.a] + r.text).toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort == 2
        ? a.a - b.a || a.e - b.e || a.p - b.p || a.i - b.i
        : sort == 1
          ? (clips[b.k]?.time || 0) - (clips[a.k]?.time || 0)
          : 0,
    );
}
function star(k) {
  return b('', `mark('${k}')`, fav(k) ? 'gold' : 'sub', 'star', fav(k) ? '取消收藏' : '收藏', fav(k));
}
function mark(k) {
  if (phase == '录音中') return toast('请先结束录音');
  const previousDone=done(k),previous=learn.schedule[k];let removed;if (fav(k)) {
    removed=eventLog('dismiss',k);delete learn.schedule[k]
    S.fav = S.fav.filter((x) => x != k);
    S.done = S.done.filter((x) => x != k);
  } else {S.fav.unshift(k);eventLog('favorite',k)}
  save();
  paint();
  if(fav(k))toast('已收藏')
  else undoMessage('已取消收藏',()=>{undoEvent(removed);if(previous)learn.schedule[k]=previous;S.fav.unshift(k);if(previousDone)S.done.push(k);save();paint()})
}
function renderList() {
  q('.search').value = search;
  let items = results();
  q('#rows').innerHTML =
    items
      .map(
        ({ k, a, e, p, text }) =>
          `<div class="cell">${star(k)}<button class="fill" style="display:block;text-align:left;min-width:0" onclick="preview('${k}')">${text}${sub(titles[a] + ' · 第 ' + (e + 1) + ' 集 · 第 ' + (p + 1) + ' 页' + (clips[k] ? ' · ' + new Date(clips[k].time).toLocaleDateString() : ''))}</button>${clips[k] ? b('', `preview('${k}',true)`, 'teal', 'mic', '播放录音') : ''}${b('', `actions('${k}')`, '', 'more', '更多')}</div>`,
      )
      .join('') ||
    '<div class="pad stack">' +
      icon(tab == 1 ? 'mic' : 'star') +
      (search || filter >= 0
        ? '没有匹配的句子'
        : tab == 1
          ? '跟读时点击麦克风，即可保存第一次录音。'
          : '这里还没有句子') +
      b('回书架', "route('home')", 'soft') +
      '</div>';
  document.querySelectorAll('.dock button').forEach((el) => (el.disabled = !items.length));
}
function actions(k) {
  sheet(
    '句子操作',
    card(
      go('练习这句', `begin(false,'${k}')`) +
        go('查看原页', `begin(false,'${k}');originalPage()`) +
        go(done(k) ? '恢复复习' : '标记已掌握', `master('${k}')`) +
        (clips[k] ? go('删除录音', `removeTake('${k}')`) : ''),
    ),
  );
}
function master(k) {
  let was = done(k); const prevPlan=learn.schedule[k];if(was)delete learn.schedule[k];const logged=was?null:eventLog('master',k);
  if (!fav(k)) S.fav.unshift(k);
  S.done = was ? S.done.filter((x) => x != k) : [k, ...S.done];
  save();
  if (dlg.open) closeSheet();
  if (view == 'review') step(1);
  else paint();
  toast((was ? '已恢复到收藏' : '已掌握') + '　撤销');
  q('#toast').style.pointerEvents = 'auto';
  q('#toast').onclick = () => {
    if(prevPlan)learn.schedule[k]=prevPlan;if(logged)undoEvent(logged);S.done = was ? [k, ...S.done] : S.done.filter((x) => x != k);
    save();
    paint();
    toast('已撤销');
  };
}
function begin(random, k) {
  queue = results().map((r) => r.k);
  if (random)
    for (let j = queue.length - 1; j > 0; j--) {
      let n = Math.floor(Math.random() * (j + 1));
      [queue[n], queue[j]] = [queue[j], queue[n]];
    }
  at = k ? queue.indexOf(k) : 0;
  reviewMode = 0;
  origin = false;
  loadReview();
}
function loadReview() {
  ({ a: B, e: E, p: P, i: I } = item(queue[at]));
  route('review');
}
function originalPage() {
  origin = true;
  mode = 2;
  route('read');
}
function prefs() {
  return (
    header('设置') +
    '<div class="body narrow">' +
    label('学习') +
    card(
      go('阅读与播放', 'options(1)', S.playback[1].speed + '×') +
        go('跟读与录音', 'options(2)', C.auto ? '自动录音' : '手动录音') +
        go('复读设置', 'options(3)') +
        go('纯听设置', 'options(4)'),
    ) +
    label('单词学习') +
    card(b('打开词卡自动发音<i class="switch"></i>', 'C.wordAudio=C.wordAudio===false;save();paint()', 'cell '+(C.wordAudio!==false?'yes':''),'','打开词卡自动发音')) +
    label('显示') +
    card(go('阅读背景与字号', 'options(5)')) +
    label('数据与存储') +
    card(go('自动收藏与复习','discoveryPanel()')+go('导出学习分析','analysisPanel()')+go('备份与恢复','backupPanel()')+go('显示与播放辅助','extras()')+go('录音空间', 'storage()', space()) + go('关于英语书架', 'showAbout()', 'v__VERSION__')) +
    label('学习数据仅保存在当前设备') +
    '</div>' +
    nav(3)
  );
}
function space() {
  return (Object.values(clips).reduce((s, r) => s + r.blob.size, 0) / 1024).toFixed(1) + ' KB';
}
function storage() {
  sheet(
    '录音空间',
    card(
      go(
        '我的录音',
        "tab=1;filter=-1;search='';route('list')",
        Object.keys(clips).length + ' 条 · ' + space(),
      ) + b('清除全部录音', "removeTake('*')", 'cell red'),
    ) + label('每句只保存最新一条，存放在当前浏览器。清除网站数据会删除录音。'),
  );
}
function opt(t, k, values, suffix = '', labels) {
  return (
    label(t) +
    '<div class="seg">' +
    values
      .map((v, i) =>
        b(
          labels ? labels[i] : v + suffix,
          `change('${k}',${v})`,
          (S.playback[setting]?.[k] ?? C[k]) == v ? 'yes' : '',
        ),
      )
      .join('') +
    '</div>'
  );
}
function switchRow(t, k) {
  return b(
    t + '<i class="switch"></i>',
    `change('${k}',${!(S.playback[setting]?.[k] ?? C[k])})`,
    'cell ' + ((S.playback[setting]?.[k] ?? C[k]) ? 'yes' : ''),
    '',
    t,
  );
}
let setting;
function change(k, v) {
  if (['speed', 'gap', 'chain'].includes(k)) S.playback[setting][k] = v;
  else C[k] = v;
  if (C.compare && k == 'echo') C.compare = false;
  if (C.compare) C.echo = false;
  if (!C.auto || C.unit) C.compare = false;
  if (C.unit) C.auto = false;
  save();
  options(setting);
  paint();
}
function options(m) {
  if (!dlg.open && isStudy() && (source || paused || phase === '轮到你读啦' || phase === '准备继续')) {
    settingsPause = { resume: !paused, unit: C.unit };
    if (!paused) toggle();
  }
  setting = m;
  let scroll = dlg.scrollTop;
  sheet(
    m == 5 ? '阅读显示' : modes[m] + '设置',
    m == 5
      ? opt('跟读文字', 'size', [19, 23, 28], '', ['小', '标准', '大']) +
          opt('阅读背景', 'bg', [0, 1, 2], '', ['暖白', '浅灰', '薄荷'])
      : opt('播放速度', 'speed', [0.5,0.75,0.8, 0.9, 1,1.1, 1.2, 1.5], '×') +
          (m == 2
            ? opt('跟读方式', 'unit', [0, 1], '', ['按句跟读', '按页跟读']) +
              opt('留给我读的时间', 'factor', [1, 1.5, 2, 3], ' 倍') +
              opt('练习轮数', 'count', [1, 2, 3], ' 次') +
              label('录音只用于按句跟读') +
              card(
                (C.unit
                  ? ''
                  : switchRow('跟读时自动录音', 'auto') +
                    (C.auto ? switchRow('录音后自动对比', 'compare') : '')) +
                  switchRow('跟读后再听原音', 'echo'),
              )
            : '') +
          (m == 3 || m == 4
            ? opt(
                '重复次数',
                m == 3 ? 'repeat' : 'listen',
                m == 3 ? [2, 3, 5, 999] : [1, 2, 3, 5],
                '',
                m == 3 ? ['2', '3', '5', '∞'] : null,
              )
            : '') +
          (m
            ? opt('间隔', 'gap', [0, 1, 2, 3, 5], ' 秒') +
              label('播放') +
              card(
                ([2, 3].includes(m) ? switchRow('自动进入下一页', m == 3 ? 'repeatNext' : 'next') : '') +
                  (m == 4
                    ? switchRow('连续播放下一集', 'continuous')
                    : m != 3
                      ? switchRow('连续播放下一集', 'chain')
                      : ''),
              )
            : '') +
          b('恢复默认设置', 'resetSettings()', 'teal'),
  );
  dlg.scrollTop = scroll;
}

function resetSettings() {
  S.playback[setting] = { speed: 1, gap: 1, chain: false };
  const keys = [
    [],
    [],
    ['factor', 'count', 'unit', 'auto', 'compare', 'echo', 'next'],
    ['repeatNext', 'repeat'],
    ['listen', 'continuous'],
  ][setting];
  for (const k of keys) C[k] = defaults[k];
  save();
  options(setting);
  paint();
}
