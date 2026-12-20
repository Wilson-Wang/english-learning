const wordDialog = document.body.appendChild(document.createElement('dialog'));
wordDialog.className = 'word-card';
wordDialog.setAttribute('aria-label', '单词学习');
let currentWord, readingPause, wordHold;

function wordPanel(k, index) {
  if (['准备麦克风…','录音中','保存中…'].includes(phase)) return;
  if (!wordDialog.open) {
    const running = !paused && !!(source || after);
    if (running) toggle();
    readingPause = { running, paused, round };
  }
  stopWordAudio();
  const [key, info] = wordKey(k,index);
  const r = item(k);
  const tag = books[r.a].dictionary?.[info.text.toLowerCase()]?.pos;
  const pos = typeof tag === 'string' && tag.trim() || wordPos.get(info.text.toLowerCase());
  currentWord = { k,index,key,info,r,pos };
  renderWord();
  if (!wordDialog.open) wordDialog.showModal();
  positionWord();
  if (C.wordAudio !== false) playWord(1);
}

function positionWord() {
  if (!wordDialog.open) return;
  const d = wordDialog, {r,index} = currentWord;
  q('.word-focus')?.classList.remove('word-focus');
  const hit = !dlg.open && view==='read' && B===r.a && E===r.e && P===r.p &&
    q('.word-hit[data-line="'+r.i+'"][data-word="'+index+'"]');
  d.style.left = d.style.top = '';
  if (!hit) return;
  hit.classList.add('word-focus');
  const rect = hit.getBoundingClientRect();
  const x = rect.x + rect.width/2, y = rect.y + rect.height/2;
  const w = d.offsetWidth, height = d.offsetHeight;
  let left = (innerWidth-w)/2, top = (innerHeight-height)/2;
  if (innerWidth > innerHeight) left = x < innerWidth/2 ? innerWidth-w-18 : 18;
  else top = y < innerHeight/2 ? innerHeight-height-22 : 22;
  d.style.left = Math.max(0,left)+'px';
  d.style.top = Math.max(0,top)+'px';
}
window.addEventListener('resize', () => requestAnimationFrame(positionWord));
new ResizeObserver(positionWord).observe(wordDialog);

function closeWord(restore=true) {
  clearTimeout(wordHold);
  stopWordAudio();
  wordDialog.close();
  q('.word-focus')?.classList.remove('word-focus');
  const saved = readingPause;
  currentWord = readingPause = null;
  if (q('#wordRows')) wordRows();
  if (!restore || !saved.paused || document.hidden) return;
  round = saved.round;
  paused = saved.paused;
  if (saved.running) toggle();
  else status('已暂停');
}
wordDialog.oncancel = e => { e.preventDefault(); closeWord(); };
// The tap that opens the dialog can also send a click to its backdrop.
let backdropDown = false;
wordDialog.onpointerdown = e => { backdropDown = e.target === wordDialog; };
wordDialog.onpointercancel = () => { backdropDown = false; };
wordDialog.onclick = e => {
  const outside = backdropDown && e.target === wordDialog;
  backdropDown = false;
  if (!outside) return;
  const inside = el => {
    const r = el.getBoundingClientRect();
    return e.clientX>=r.left && e.clientX<=r.right && e.clientY>=r.top && e.clientY<=r.bottom;
  };
  if (inside(wordDialog)) return;
  closeWord();
};

function renderWord() {
  clearTimeout(wordHold);
  const {k,index,key,info,pos,r} = currentWord;
  const saved = learn.words[key], plan = learn.schedule[key];
  const meaning = saved?.meaning ?? info.meaning;
  const dueDate = plan?.due;
  const review = plan?.mastered ? '已掌握' : !dueDate || dueDate<=day() ? '今天可复习' :
    '下次复习 · '+(dueDate===day(1)?'明天':dueDate);
  const text = JSON.parse(decodeURIComponent(k))[4];
  let offset = 0, sentence = h(text);
  for (const token of tokens(k).slice(0,index+1)) {
    const at = text.toLowerCase().indexOf(token.toLowerCase(),offset);
    if (at<0) { sentence = h(text); break; }
    offset = at+token.length;
    sentence = h(text.slice(0,at))+'<mark>'+h(text.slice(at,offset))+'</mark>'+h(text.slice(offset));
  }
  wordDialog.innerHTML = `
    <div class="word-head">
      ${b('', 'toggleWord()', 'word-star '+(saved?'saved':''),'star',saved?'取消收藏':'收藏生词',!!saved)}
      ${b('×','closeWord()','word-close','','关闭词卡')}
    </div>
    <h2 lang="en">${h(info.text)}</h2>
    ${info.ipa?'<div class="word-ipa">'+h(info.ipa)+'</div>':''}
    <div class="word-actions">
      ${b('听发音','playWord(1)','primary normal','sound')}
      ${b('慢速听','playWord(0.75)','soft slow','clock')}
    </div>
    <div class="word-gloss">
      ${pos?'<small>'+h(pos)+'</small>':''}
      <button id="gloss" aria-label="显示或隐藏释义">${h(meaning||'暂无释义')}</button>
      <small>轻点显隐 · 长按编辑</small>
    </div>
    <div class="word-example">
      ${bar('<strong>原文例句</strong>', b('听例句','playWord(0)','teal example','sound'))}
      <button lang="en" class="example-text" onclick="playWord(0)">${sentence}</button>
      <button class="word-origin" onclick="openWordSource()">${h(titles[r.a])} · 第 ${r.e+1} 集 · 第 ${r.p+1} 页 ${icon('next')}</button>
    </div>
    <div class="word-feedback" role="status"></div>
    <div class="word-note" role="status">${saved?'已收藏 · '+review:''}</div>`;
  const gloss = q('#gloss');
  gloss.oncontextmenu = e => e.preventDefault();
  gloss.onpointerdown = () => {
    wordHold = setTimeout(() => {
      const box = q('.word-gloss');
      box.innerHTML = '<input id="meaning" maxlength="200" aria-label="中文释义">'+
        row(b('取消','renderWord()','soft'),b(saved?'保存':'保存并收藏','storeWord(document.getElementById(\'meaning\').value)','primary'));
      q('#meaning').value = meaning;
      q('#meaning').focus();
    },550);
  };
  gloss.onpointerup = gloss.onpointercancel = gloss.onpointerleave = () => clearTimeout(wordHold);
  gloss.onclick = () => {
    currentWord.hidden = !currentWord.hidden;
    gloss.textContent = currentWord.hidden ? '点击查看释义' : meaning || '暂无释义';
  };
  currentWord.hidden = false;
  positionWord();
}
function openWordSource() {
  const k = currentWord.k;
  closeWord(false);
  jumpExample(k);
}
function storeWord(meaning) {
  const {k,key,info} = currentWord;
  const old = learn.words[key];
  if (!old) eventLog('word',key);
  learn.words[key] = {...info,meaning:meaning.trim(),refs:[...new Set([k,...(old?.refs||[])])],time:Date.now()};
  save();
  renderWord();
}
function toggleWord() {
  const {key,info} = currentWord;
  const old = learn.words[key], plan = learn.schedule[key];
  if (!old) return storeWord(info.meaning);
  delete learn.words[key];
  delete learn.schedule[key];
  save();
  renderWord();
  q('.word-note').innerHTML = '已移出生词本 <button class="teal">撤销</button>';
  q('.word-note button').onclick = () => {
    learn.words[key] = old;
    if (plan) learn.schedule[key] = plan;
    save();
    renderWord();
  };
}
function stopWordAudio() {
  halt();
  window.speechSynthesis?.cancel();
  wordDialog.querySelector('.sounding')?.classList.remove('sounding');
}
async function playWord(rate) {
  stopWordAudio();
  const {k,index,r,info} = currentWord, t = serial;
  q('.word-feedback').textContent = '';
  const button = wordDialog.querySelector(!rate?'.example':rate===1?'.normal':'.slow');
  button.classList.add('sounding');
  const end = () => button.classList.remove('sounding');
  const failed = () => {
    if (t!==serial) return;
    end();
    q('.word-feedback').textContent = rate?'单词发音不可用，请听例句':'例句播放失败，请重试';
  };
  const word = r.words?.[index];
  try {
    if (!rate || word?.end>word?.start) {
      const buf = await buffer(k,false);
      if (t!==serial) return;
      const clip = rate ? word : ShelfCore.clipBounds(lines[eps[r.a][r.e][r.p]],r.i);
      sound(buf,clip.start,Math.min(clip.end,buf.duration),rate||1,end,t,null,false,clip.start);
      return;
    }
    const voice = window.speechSynthesis?.getVoices().find(v=>v.localService && v.lang.startsWith('en'));
    if (!voice) return failed();
    const message = new SpeechSynthesisUtterance(info.text);
    message.voice = voice;
    message.lang = voice.lang;
    message.rate = rate;
    message.onend = end;
    message.onerror = failed;
    speechSynthesis.speak(message);
  } catch { failed(); }
}
