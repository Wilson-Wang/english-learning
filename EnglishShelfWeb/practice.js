const q = (s) => document.querySelector(s),
  root = q('#content'),
  dlg = document.body.appendChild(document.createElement('dialog')),
  paths = {
    shelf:'M4 4V20M9 4V20M14 5L19 20M2 20H22M4 8H9',
    cards:'M3 8h15v13H3zM6 4h15v13M7 13h7M7 16h4',
    chart:'M4 20V11M12 20V4M20 20V8',
    sort:'M5 6h14M5 12h10M5 18h6',
    down:'M6 9l6 6 6-6',
    search: 'M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0M15 15l6 6',
    shuffle: 'M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3q2 0 4-3M14 9q2-3 3-3h4m-3-3 3 3-3 3',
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
function cover(i,c=''){
 if(covers[i])return `<div class="cover ${c}"><img alt="" src="${covers[i]}"></div>`
 const motif=[
  '<path d="M33 99V47m-12 27 12-24 12 24h-5l9 13H16l10-13Z" fill="currentColor" stroke="currentColor" stroke-width="3"/>',
  '<path fill="currentColor" d="M18 86V61L38 42L57 61V88ZM45 44V38H51V50Z"/><path fill="#ffdf91" d="M25 64h8v9h-8zm16 0h8v9h-8z"/>',
  '<path fill="currentColor" d="M18 78H80L69 91H30ZM48 28V74H16ZM52 35L72 74H52Z"/>',
  '<path fill="currentColor" d="M24 90L30 47H46L52 90ZM24 44L38 31L52 44ZM30 40H46V51H30Z"/><path fill="#ffe5a1" d="M33 44H43V49H33ZM30 58H46L47 65H29Z"/>',
  '<path fill="currentColor" d="M20 87L37 43L55 74L78 49L107 100Z"/><path fill="#fffaea" d="M30 61L37 43L47 61L38 57Z"/>',
  '<path fill="currentColor" d="M39 92V72C8 77 10 52 26 50C22 25 56 29 54 48C80 51 69 78 45 72V92Z"/>'
 ][i%6]
 const art=`<svg aria-hidden="true" viewBox="0 0 160 130" preserveAspectRatio="none">
 <circle cx="110" cy="46" r="24" fill="#ffe5a1"/>
 <path d="M0 66Q31 29 85 76T160 58V130H0" fill="currentColor" opacity=".28"/>
 <path d="M0 94Q52 104 101 77T160 65V130H0" fill="currentColor" opacity=".6"/>
 <path d="M0 82Q47 75 95 102T160 99V130H0" fill="currentColor"/>
 <path d="M23 27q7-2 12 5 3-8 11-9M48 41q6-2 9 3 3-6 8-6" stroke="currentColor" stroke-width="2" fill="none"/>
 ${motif}
 </svg>`
 return `<div aria-hidden="true" class="cover ${c} tone-${i%6}"><b>${titles[i]}</b>${art}</div>`
}
function pageHeader(title,actions=''){
 return `<header class="page-title${view==='home'?' shelf-toolbar':''}"><h1>${title}</h1><div>${actions}</div></header>`
}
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
  tab = 3,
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
const shelfLogo=`<svg viewBox="0 0 42 42"><rect x="1" y="1" width="40" height="40" rx="13" fill="#0d7469"/><circle cx="21" cy="15" r="6" fill="#ffcf74"/><path d="M8 17q7-1 12 5v11Q14 28 8 29ZM34 17q-7-1-12 5v11q6-5 12-4Z" fill="white"/></svg>`
const landscape=`<svg class="land" viewBox="0 0 440 250" preserveAspectRatio="none" aria-hidden="true">
<defs><linearGradient id="fade"><stop stop-color="white" stop-opacity="0"/><stop offset=".65" stop-color="white"/></linearGradient><mask id="mist"><rect width="440" height="250" fill="url(#fade)"/></mask></defs>
<g mask="url(#mist)"><circle cx="342" cy="90" r="43" fill="#ffe6a0"/>
<path fill="#fff" opacity=".7" d="M134 91h106q-4-16-20-11-13-36-39-10-16-4-20 10-18-4-27 11M324 110h102q-10-18-25-12-6-26-31-13-13-1-19 13-14-2-27 12"/>
<path fill="#a7d4c4" d="M0 229Q128 187 218 146T440 135V250H0"/>
<path fill="#81bdaa" d="M0 211Q108 146 270 194T440 159V250H0"/>
<path fill="#4d9c87" d="M0 240Q130 261 267 208T440 178V250H0"/>
<path fill="#277365" d="M0 247Q239 214 344 235T440 205V250H0"/>
<path fill="none" stroke="#31786d" stroke-width="2.5" stroke-linecap="round" d="M250 47q8 0 12 7 3-9 14-11M219 61q6 0 9 5 4-6 10-7"/>
<g fill="#337f6e"><path d="M375 194l11-22h-6l10-18h-5l10-23 10 23h-5l10 18h-6l11 22h-18v13h-4v-13Z"/><path d="M321 187l11-20h-5l10-22 10 22h-5l11 20h-14v11h-4v-11Z"/></g>
<g transform="translate(270 162)"><path d="M0 17L22 2l24 15v24H0Z" fill="#ffefce"/><path d="M-4 19L22-2l28 21h-8L22 5 4 19Z" fill="#b8653b"/><path d="M8 23h8v8H8zm17-1h11v19H25z" fill="#396659"/></g></g></svg>`
function nav(n) {
  return (
    '<nav aria-label="主导航"><div class="brand">'+shelfLogo+'英语书架</div>' +
    ['书架', '练习','学习', '设置']
      .map((t, i) =>
        b(t, `route('${['home', 'list','stats', 'prefs'][i]}')`, n == i ? 'active' : '', ['shelf','cards','chart','gear'][i]),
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
  if(v!=='cards')undoReview=null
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
  root.classList.toggle('has-nav',['home','list','stats','prefs'].includes(view));
  root.innerHTML = { home, series, list, prefs, stats, cards, read: study, review: study }[view]();
  if (view == 'list') renderList();
  if (view == 'series') q('.search').value = epQuery;
  if(view=='read'){displayPDF();readerTools()}
  applyDisplay();
  if(view==='cards'&&!revealed&&q('#review-image'))quizPicture(item(ref(activeBatch()[0])),q('#review-image'))
  if (view == 'home') {
    if(q('#shelf-search'))q('#shelf-search').value=shelfQuery
    queueMicrotask(applyPendingUpdate)
  }
}
let shelfQuery='',searchOpen=false
function toggleSearch(){
 searchOpen=!searchOpen;shelfQuery='';paint()
 if(searchOpen)q('#shelf-search').focus()
}
function home() {
  let [a, e, p, i] = S.last || [];
  const top=pageHeader('我的书架',(books.length?b('','toggleSearch()','','search','搜索教材'):'')+
   b('','importZip()','soft','plus','导入教材')+b('','manage()','','more','管理书架'))
  if (!books.length) {
    searchOpen=false;shelfQuery=''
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
  }
  const reminder=shelfReminder()
  const reading=S.last?`${cover(a,'hero-cover')}<article>
    <div class="reading-meta">${titles[a]} · 第 ${e+1} 集</div>
    <h2>${names[a][e]}</h2>
    <div class="reading-progress"><progress aria-label="本集阅读进度" value="${p+1}" max="${eps[a][e].length}"></progress>
    ${sub(`第 ${p+1} / ${eps[a][e].length} 页`)}</div>
  </article>`:''
  return (
    top +
    '<div class="body library">'+
    (reading||reminder?`<section class="hero">${landscape}
      ${reading}
      <div class="hero-actions">
       ${reading?b('继续阅读','resumeBook()','primary','play'):''}
       ${reminder}
       ${b('','todayMenu()','hero-more','more','今日学习选项')}
      </div>
    </section>`:'')+
    bar('<h2>我的教材 <span>'+books.length+' 本</span></h2>',b(['最近阅读','导入时间','书名'][S.sort]+icon('down'),'orderBooks()','teal','sort','书架排序'))+
    (searchOpen?`<input type="search" id="shelf-search" class="search" placeholder="搜索教材名称" aria-label="搜索教材名称" oninput="shelfQuery=this.value;q('.shelf').innerHTML=shelfBooks()">`:'')+
    '<div class="shelf">'+shelfBooks()+'</div></div>'+nav(0)
  )
}
function shelfBooks(){
 const match=shelfQuery.trim().toLowerCase()
 return books.map((_,i)=>i).filter(i=>books[i].title.toLowerCase().includes(match))
  .sort((x,y)=>S.sort===2?books[x].title.localeCompare(books[y].title):S.sort?
   (books[y].importedAt||0)-(books[x].importedAt||0):(S.progress[y]?.time||0)-(S.progress[x]?.time||0))
  .map(i=>{
   const series=eps[i],state=S.progress[i]
   const progress=series.reduce((sum,pages,e)=>{
    const r=state?.[e]
    return sum+(r?.end?1:r?(r.p+1)/pages.length:0)
   },0)
   const count=series.filter((_,e)=>state?.[e]?.end).length
   const status=!state?'未开始':count===series.length?'已完成':series.length===1?
     (state[0].p+1)+' / '+series[0].length+' 页':count+' / '+series.length+' 集已读完'
   return `<button class="book" onclick="openSeries(${i})">${cover(i)}<strong>${titles[i]}</strong>
    <small class="bar"><span>共 ${series.length} 集</span><span>${status}</span></small>
    <progress aria-label="教材阅读进度" max="${series.length}" value="${progress}"></progress></button>`
  }).join('')||b('没有匹配的教材 · 清除搜索','toggleSearch()','soft')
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
    `<div class="body narrow series-page"><div class="row series-head">${cover(B, 'tiny')}<div><h2>${titles[B]}</h2>${sub('共 ' + eps[B].length + ' 集')}<br>${b(S.progress[B] ? '继续第 ' + (e + 1) + ' 集' : '开始阅读', `enter(${e},${p},${i})`, 'primary', 'play')}</div></div>${bar('<input type="search" aria-label="搜索分集" class="search" placeholder="搜索分集" oninput="epQuery=this.value;showEpisodes()">', b(desc ? '倒序 ↓' : '正序 ↑', "desc=!desc;this.textContent=desc?'倒序 ↓':'正序 ↑';showEpisodes()", 'teal'))}<div class="card" id="episodes">${episodeRows()}</div></div>`
  );
}
function showEpisodes() {
  q('#episodes').innerHTML = episodeRows();
}
function episodeRows() {
  return (
    (desc ? names[B].map((_, i) => i).reverse() : names[B].map((_, i) => i))
      .filter((e) => (books[B].episodes[e].title + (e + 1)).toLowerCase().includes(epQuery.toLowerCase()))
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
 const words=tab===3
 const tabs=[3,0,1,2].map(i=>{
  const text=['收藏句子','我的录音','已掌握','生词本'][i]
  return `<button aria-label="${text}" aria-pressed="${tab===i}" onclick="halt();tab=${i};search='';filter=-1;sort=${i===1?1:0};paint()">${text}<span>${sets(i).length}</span></button>`
 }).join('')
 const options=['全部教材',...titles].map((t,i)=>`<option value="${i-1}" ${filter===i-1?'selected':''}>${t}</option>`).join('')
 const orders=['最近收藏','最近录音','教材顺序','字母顺序'].map((t,i)=>words&&i===1?'':`<option value="${i}" ${sort===i?'selected':''}>${t}</option>`).join('')
 const placeholder=words?'搜索单词、释义或教材':'搜索句子或教材'
 return pageHeader('我的练习',b('','practiceMenu()','','gear','复习选项'))+
  `<div class="body practice-page">${reviewBar()}
   <section class="practice-bank">
    <div class="practice-tabs">${tabs}</div>
    <div class="practice-filters">
     <label>${icon('search')}<input type="search" class="search" aria-label="${placeholder}" placeholder="${placeholder}" oninput="search=this.value;renderList()"></label>
     <select aria-label="筛选教材" onchange="filter=+this.value;renderList()">${options}</select>
     <select aria-label="排序" onchange="sort=+this.value;renderList()">${orders}</select>
    </div>
    <div class="bar practice-actions"><small aria-live="polite" id="result-count"></small>
     ${row(b('随机练习','begin(true)','teal','shuffle'),b('顺序练习','begin(false)','teal','play'))}</div>
    <div id="rows" class="card"></div>
   </section>
  </div>`+nav(1)
}
function practiceMenu(){
 sheet('复习选项',card((activeBatch().length?go('继续本轮','plan()'):due().length?go('选一组','plan()'):'')+
  go('自动收藏与复习','discoveryPanel()')+go('学习情况',"route('stats')")))
}
function sets(t) {
 if(t===3)return Object.keys(learn.words).filter(ref)
 return t===1?Object.keys(clips).filter(k=>item(k)):S.fav.filter(k=>item(k)&&done(k)===(t===2))
}
function results() {
 const query=search.trim().toLowerCase(),matches=[]
 for(const k of sets(tab)){
  const word=learn.words[k]
  const refs=word?[ref(k),...examples(k)]:[k]
  for(const key of new Set(refs)){
   const r=item(key)
   if(filter>=0&&filter!==r.a)continue
   const raw=unpackKey(key)[4]
   const info=word?savedWord(key,k):null
   if(word&&info.idx<0)continue
   if(![books[r.a].title,raw,word?.text,info?.meaning].join(' ').toLowerCase().includes(query))continue
   matches.push({...r,key:k,word,info,raw})
   break
  }
 }
 if(sort===2)return matches.sort((a,b)=>a.a-b.a||a.e-b.e||a.p-b.p||a.i-b.i)
 if(sort===3)return matches.sort((a,b)=>(a.word?.text||a.raw).localeCompare(b.word?.text||b.raw,'en'))
 if(sort===1)return matches.sort((a,b)=>(clips[b.k]?.time||0)-(clips[a.k]?.time||0))
 if(tab===3)return matches.sort((a,b)=>b.word.time-a.word.time)
 if(tab===1){
  const rank=new Map(S.fav.map((k,i)=>[k,i]))
  matches.sort((a,b)=>(rank.get(a.k)??S.fav.length)-(rank.get(b.k)??S.fav.length))
 }
 return matches
}
function star(k) {
  return b('', `mark('${k}')`, fav(k) ? 'gold' : 'sub', 'star', fav(k) ? '取消收藏' : '收藏', fav(k));
}
function mark(k) {
  if (phase == '录音中') return toast('请先结束录音');
  const previousIndex=S.fav.indexOf(k),previousDone=done(k),previous=learn.schedule[k];let removed;if (fav(k)) {
    removed=eventLog('dismiss',k);delete learn.schedule[k]
    S.fav = S.fav.filter((x) => x != k);
    S.done = S.done.filter((x) => x != k);
  } else {S.fav.unshift(k);eventLog('favorite',k)}
  save();
  paint();
  if(fav(k))toast('已收藏')
  else undoMessage('已取消收藏',()=>{undoEvent(removed);if(previous)learn.schedule[k]=previous;S.fav.splice(previousIndex,0,k);if(previousDone)S.done.push(k);save();paint()})
}
function renderList() {
  const input=q('.practice-filters input');if(input.value!==search)input.value=search;
  const items=results(),filtered=search||filter>=0
  q('#result-count').textContent='共 '+items.length+' 条'
  q('.practice-actions').hidden=!items.length
  q('#rows').innerHTML=items.map(({k,key,a,e,p,text,word,info})=>{
   const clip=clips[k]
   const meta=titles[a]+' · 第 '+(e+1)+' 集 · 第 '+(p+1)+' 页'+(!word&&clip?' · '+new Date(clip.time).toLocaleDateString():'')
   const open=word?`wordPanel('${k}',${info.idx},{savedKey:'${key}'})`:`preview('${k}')`
   const copy=word?`<div><strong lang="en">${h(word.text)}</strong><em>${h(info.meaning)}</em></div><p lang="en">${markedExample(k,info.idx)}</p>`:`<strong lang="en">${text}</strong>`
   const play=word?`speakSaved('${k}',${info.idx})`:`preview('${k}',${tab===1})`
   const more=word?`wordActions('${key}','${k}',${info.idx})`:`actions('${k}')`
   return `<div class="practice-line">
    ${cover(a,'mini')}
    <button class="line-text" onclick="${open}">${copy}${sub(meta)}</button>
    <div class="line-tools">${b('',play,'soft',tab===1?'mic':'sound',tab===1?'播放录音':word?'听发音':'听原句')}${b('',more,'','more','更多')}</div>
   </div>`
  }).join('')||'<div class="empty-bank stack">'+icon(tab===1?'mic':tab===3?'book':'star')+
   (filtered?'没有匹配的内容':tab===3?'阅读时长按单词查词，可点星星收藏。':tab===1?'跟读时点击麦克风，即可保存第一次录音。':tab===2?'标记为已掌握的句子会出现在这里。':'阅读时点星星收藏句子，反复点读的难句也会自动加入。')+
   (filtered?b('清除筛选',"search='';filter=-1;paint()",'soft'):b('回书架',"route('home')",'soft'))+'</div>'
}
function wordActions(w,k,i){
 sheet('生词操作',card(go('练习这个词',`batch(['${w}'])`)+go('查看原页',`jumpExample('${k}')`)+
 go('移出生词本',`closeSheet();wordPanel('${k}',${i},{savedKey:'${w}',silent:true});toggleWord()`)))
}
function actions(k) {
  sheet(
    '句子操作',
    card(
      go(fav(k)?'取消收藏':'收藏',`closeSheet();mark('${k}')`)+
        (clips[k]?go('播放录音',`closeSheet();preview('${k}',true)`):'')+
        go('练习这句', `begin(false,'${k}')`) +
        go('查看原页', `begin(false,'${k}');originalPage()`) +
        go(done(k) ? '恢复复习' : '标记已掌握', `master('${k}')`) +
        (clips[k] ? go('删除录音', `removeTake('${k}')`) : ''),
    ),
  );
}
function master(k) {
  const wasFavorite=fav(k);let was = done(k); const prevPlan=learn.schedule[k];if(was)delete learn.schedule[k];const logged=was?null:eventLog('master',k);
  if (!fav(k)) S.fav.unshift(k);
  S.done = was ? S.done.filter((x) => x != k) : [k, ...S.done];
  save();
  if (dlg.open) closeSheet();
  if (view == 'review') step(1);
  else paint();
  toast((was ? '已恢复到收藏' : '已掌握') + '　撤销');
  q('#toast').style.pointerEvents = 'auto';
  q('#toast').onclick = () => {
    if(!wasFavorite)S.fav=S.fav.filter(x=>x!==k)
    if(prevPlan)learn.schedule[k]=prevPlan;if(logged)undoEvent(logged);S.done = was ? [k, ...S.done] : S.done.filter((x) => x != k);
    save();
    paint();
    toast('已撤销');
  };
}
function begin(random, k) {
  const keys=results().map(r=>r.key);
  if (random)
    for (let j = keys.length - 1; j > 0; j--) {
      let n = Math.floor(Math.random() * (j + 1));
      [keys[n], keys[j]] = [keys[j], keys[n]];
    }
  if(tab===3)return batch(keys)
  queue=keys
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
    pageHeader('设置') +
    '<div class="body narrow settings"><section>' +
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
    card(go('阅读背景与字号', 'options(5)')+go('显示与播放辅助','extras()')) +
    '</section><section>'+label('复习与分析')+
    card(go('自动收藏与复习','discoveryPanel()')+go('导出学习分析','analysisPanel()'))+
    label('数据与存储') +
    card(go('备份与恢复','backupPanel()')+go('录音空间', 'storage()', space()))+
    label('学习数据仅保存在当前设备') +
    card(go('关于英语书架', 'showAbout()', 'v__VERSION__'))+
    '</section></div>' +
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
        "tab=1;sort=1;filter=-1;search='';route('list')",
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
