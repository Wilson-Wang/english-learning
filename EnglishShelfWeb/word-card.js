const wordDialog = document.body.appendChild(document.createElement('dialog'));
wordDialog.className = 'word-card';
wordDialog.setAttribute('aria-label', '单词学习');
let currentWord, readingPause;

function wordPanel(k, index, {savedKey,silent=false}={}) {
  if (['准备麦克风…','录音中','保存中…'].includes(phase)) return;
  if (!wordDialog.open) {
    const running = isStudy() && !paused && !!(source || after);
    if (running) toggle();
    readingPause = { running, paused, round };
  }
  stopWordAudio();
  const [key, info, span] = wordKey(k,index);
  const previous = wordKey(k,index,true)[0];
  const linked = !learn.words[key] && span.first===span.last && learn.words[previous]?.refs.includes(k);
  currentWord = { k,index,key:savedKey || (linked ? previous : key),info,r:item(k),span };
  if (!savedKey) observe('lookup',k,currentWord);
  renderWord();
  if (!wordDialog.open) wordDialog.showModal();
  positionWord();
  if (!silent && C.wordAudio !== false) playWord(1);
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
  stopWordAudio();
  wordDialog.close();
  q('.word-focus')?.classList.remove('word-focus');
  const saved = readingPause;
  currentWord = readingPause = null;
  if (view==='list')paint();
  if (!restore || !saved.paused || document.hidden) return;
  round = saved.round;
  paused = saved.paused;
  if (isStudy() && saved.running) toggle();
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

function markedExample(k,index){
  const span=wordKey(k,index)[2],text=unpackKey(k)[4]
  let offset=0,start
  for(const [i,token] of tokens(k).slice(0,span.last+1).entries()){
    const at=text.toLowerCase().indexOf(token.toLowerCase(),offset)
    if(at<0)return h(text)
    if(i===span.first)start=at
    offset=at+token.length
  }
  return h(text.slice(0,start))+'<mark>'+h(text.slice(start,offset))+'</mark>'+h(text.slice(offset))
}
function renderWord() {
  const {k,key,info,span,index} = currentWord;
  const saved = learn.words[key];
  const meaning = info.meaning;
  const sentence=markedExample(k,index)
  wordDialog.innerHTML = `
    <div class="word-head">
      ${b('', 'toggleWord()', 'word-star '+(saved?'saved':''),'star',saved?'取消收藏':'收藏生词',!!saved)}
      ${b('×','closeWord()','word-close','','关闭词卡')}
    </div>
    <h2 lang="en">${h(info.text)}</h2>
    <div id="gloss">${h(meaning||'暂无本句释义')}</div>
    <div class="word-actions">
      ${b('听发音','playWord(1)','primary normal','sound')}
      ${b('听原句','playWord(0)','soft example','book')}
    </div>
    <div class="word-example">
      <small>书中原句</small>
      <p lang="en" class="example-text">${sentence}</p>
      ${span.translation?'<div class="translation">'+h(span.translation)+'</div>':''}
    </div>
    <div class="word-feedback" role="status"></div>
    <div class="word-note" role="status"></div>`;
  positionWord();
}
function storeWord() {
  const {k,key,info} = currentWord;
  const old = learn.words[key];
  if (old?.refs.includes(k) && (!info.meaning || old.meaning===info.meaning)) return;
  if (!old) eventLog('word',key);
  learn.words[key] = {...info,meaning:info.meaning||old?.meaning||'',refs:[...new Set([k,...(old?.refs||[])])],time:Date.now()};
  save();
}
function toggleWord() {
  const {key} = currentWord;
  const old = learn.words[key], plan = learn.schedule[key];
  if (!old) { storeWord(); return renderWord(); }
  const removed=eventLog('dismiss',key);
  delete learn.words[key];
  delete learn.schedule[key];
  save();
  renderWord();
  q('.word-note').innerHTML = '已移出生词本 <button class="teal">撤销</button>';
  q('.word-note button').onclick = () => {
    undoEvent(removed);learn.words[key] = old;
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
  const t = serial;
  q('.word-feedback').textContent = '';
  const button = wordDialog.querySelector(rate?'.normal':'.example');
  button.classList.add('sounding');
  const end = () => button.classList.remove('sounding');
  const failed = () => {
    if (t!==serial) return;
    end();
    q('.word-feedback').textContent = rate?'单词发音不可用，请听例句':'例句播放失败，请重试';
  };
  return playWordAudio(currentWord,rate,t,end,failed)
}
function speakSaved(k,index){
 stopWordAudio()
 const [,info,span]=wordKey(k,index),t=serial
 return playWordAudio({k,r:item(k),info,span},1,t,()=>{},()=>{if(t===serial)preview(k)})
}
async function playWordAudio({k,r,info,span},rate,t,end,failed){
  const {first,last} = span;
  const word = {start:r.words?.[first]?.start,end:r.words?.[last]?.end};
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
