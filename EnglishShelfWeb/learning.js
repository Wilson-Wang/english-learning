let lastPrefs='',learn={words:{},schedule:{},events:{},session:null,settingsTime:0},period=7,revealed=false,wordFilter='',lastAction=Date.now(),lastTick=Date.now(),pendingSeconds=0,timeKind='',timeKey=''
const packPrefs=()=>({cfg:C,mode:S.mode,fav:S.fav,done:S.done,sort:S.sort,playback:S.playback})
async function loadLearning(){
 lastPrefs=JSON.stringify(packPrefs());const stored=await ShelfStorage.request(db.transaction('learning').objectStore('learning').get('state'))
 if(stored){learn=stored;learn.events=Object.fromEntries((await ShelfStorage.request(db.transaction('events').objectStore('events').getAll())).map(({uuid,...v})=>[uuid,v]));S=learn.prefs;C=S.cfg;mode=S.mode;delete learn.prefs;lastPrefs=JSON.stringify(packPrefs())}
}
function save(){
 if(JSON.stringify(packPrefs())!==lastPrefs){learn.settingsTime=Date.now();lastPrefs=JSON.stringify(packPrefs())}
 const tx=db.transaction('learning','readwrite')
 tx.objectStore('learning').put({...learn,events:undefined,prefs:packPrefs()},'state')
 tx.onabort=()=>notify('学习数据保存失败，请检查设备空间')
}
function day(n=0,now=new Date()){
 const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+n)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function eventLog(type,k,value=1){
 const eventId=crypto.randomUUID()
 learn.events[eventId]={date:day(),type,k,value}
 const tx=db.transaction('events','readwrite')
 tx.objectStore('events').put({uuid:eventId,...learn.events[eventId]})
 tx.onabort=()=>notify('统计保存失败，请检查可用空间')
 return eventId
}
function undoEvent(uuid){delete learn.events[uuid];db.transaction('events','readwrite').objectStore('events').delete(uuid)}
function flushTime(){
 if(pendingSeconds>=.1)eventLog(timeKind,timeKey,Math.round(pendingSeconds*10)/10)
 pendingSeconds=0
}
document.addEventListener('pointerdown',()=>lastAction=Date.now(),true)
setInterval(()=>{
 const now=Date.now(),elapsed=Math.min(1200,now-lastTick)/1000;lastTick=now
 const active=isStudy()&&!document.hidden&&!dlg.open
 const kind=active?(source?(mode===4&&!reviewing()?'listen':'audio'):phase==='录音中'?'voice':view==='read'&&!phase&&mode!==4&&now-lastAction<60000?'read':''):''
 const k=kind?id():''
 if(kind!==timeKind||k!==timeKey||pendingSeconds>=15)flushTime()
 timeKind=kind;timeKey=k
 if(kind)pendingSeconds+=elapsed
},1000)
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushTime();else lastAction=Date.now()})
window.addEventListener('pagehide',flushTime)
function stats(){
 const since=day(1-period),today=day();const entries=Object.values(learn.events).filter(e=>e.date>=since&&e.date<=today)
 const total=(type,list=entries)=>list.reduce((a,e)=>a+(type.includes(e.type)?e.value:0),0)
 const times=['audio','listen','voice','read']
 const metric=(t,v)=>card('<div class="pad"><h2>'+v+'</h2>'+sub(t)+'</div>')
 const days=Array.from({length:period},(_,i)=>{const date=day(i+1-period);return total(times,entries.filter(e=>e.date==date))})
 const distinct=t=>new Set(entries.filter(e=>e.type==t).map(e=>e.k)).size
 return header('我的学习')+'<div class="body narrow"><div class="seg">'+[1,7,30].map(n=>b(n===1?'今天':'近 '+n+' 天',`period=${n};paint()`,period===n?'yes':'')).join('')+'</div>'+label('学习记录 · 按本地日期')+'<div class="metrics">'+
 metric('学习时长（含静读估算）',Math.round(total(times))+' 秒')+metric('纯听时长',Math.round(total(['listen']))+' 秒')+metric('跟读句数 / 练习轮数',distinct('round')+' / '+total(['round']))+metric('复习条目 / 次数',distinct('review')+' / '+total(['review']))+metric('新增生词 / 收藏',total(['word'])+' / '+total(['favorite']))+metric('有效录音',total(['take']))+metric('完成集数 / 次数',distinct('complete')+' / '+total(['complete']))+metric('新增掌握',total(['master']))+'</div>'+
 label('每日学习时间 · 秒')+card('<div class="trend">'+days.map((n,i)=>`<div title="${day(i+1-period)} · ${Math.round(n)} 秒"><i style="height:${2+n/Math.max(1,...days)*90}px"></i>${day(i+1-period).slice(-2)}</div>`).join('')+'</div>')+label('教材总进度')+card(titles.map((t,a)=>bar(t,sub(eps[a].filter((_,e)=>S.progress[a]?.[e]?.end).length+' / '+eps[a].length+' 集'),'cell')).join('')||label('尚未导入教材'))+label('前台静读按最近 60 秒操作估算。跟读轮数表示练习流程完成，不代表发音正确。')+'</div>'+nav(2)
}
const intervals=[1,3,7,14,30]
function gradePlan(prev={},grade,today=day()){
 const d=new Date(today+'T12:00:00'),stage=prev.stage||0
 if(!grade)return {stage:Math.max(0,stage-(prev.failed===today?0:1)),due:day(1,d),failed:today}
 if(grade==1||prev.failed===today)return {...prev,due:day(1,d)}
 if(prev.last===today)return prev
 return {stage:Math.min(intervals.length,stage+1),due:day(intervals[stage]||30,d),last:today,mastered:stage>=intervals.length}
}
function examples(w){return learn.words[w].refs.filter(k=>item(k))}
function ref(k){return k.startsWith('w:')?learn.words[k]&&examples(k)[0]:fav(k)&&item(k)&&k}
function due(){
 return [...S.fav,...Object.keys(learn.words)].filter(k=>ref(k)&&!done(k)&&!learn.schedule[k]?.mastered&&(learn.schedule[k]?.due||'')<=day()).sort((a,z)=>(learn.schedule[a]?.due||'9999').localeCompare(learn.schedule[z]?.due||'9999'))
}
function activeBatch(){return learn.session?.filter(k=>ref(k))||[]}
function reviewBar(){
 const n=due().length
 return '<div class="body narrow reviewbar">'+card(bar('<div><h3>间隔复习</h3>'+sub(n+' 条可复习 · 按自己的节奏来')+'</div>',row(b('生词本','vocab()','soft','book'),b(activeBatch().length?'继续复习':'选一组','plan()','primary')),'pad'))+'</div>'
}
function plan(){
 const left=activeBatch()
 if(left.length){revealed=false;route('cards');return}
 if(!due().length)return toast('暂无到期条目，可自由复习下方的收藏')
 sheet('想练几条？',card([...new Set([5,10,due().length].filter(n=>n<=due().length))].map(n=>go(n==due().length?'全部 · '+n+' 条':n+' 条',`batch(due().slice(0,${n}))`)).join('')))
}
function batch(keys){if(!keys.length)return toast('暂无可复习条目');learn.retried=[];learn.session=keys;revealed=false;save();route('cards')}
function cards(){
 const [k,...rest]=activeBatch()
 const w=learn.words[k],r=item(ref(k))
 return header('间隔复习',b('稍后继续',"route('list')",'','back'),sub('剩余 '+(rest.length+1)+' 条'))+'<div class="body narrow">'+card('<div class="pad stack">'+sub(titles[r.a]+' · '+names[r.a][r.e])+'<h2 class="prompt">'+(w?h(w.text):r.text)+'</h2>'+
 (revealed?(w?'<h3>'+h(w.meaning||'未填写释义')+'</h3><p>'+r.text+'</p>':'')+row(b('再听一次',`preview('${r.k}')`,'soft','sound'))+row(...['再练练','有点难','记住了'].map((t,i)=>b(t,`rateCard(${i})`,i==2?'primary':'soft'))):sub('先想一想，再听原音')+b('听例句 · 看答案',`revealed=true;paint();preview('${r.k}')`,'primary','sound'))+b('跳过','rateCard(-1)','teal')+'</div>')+'</div>'
}
function rateCard(g){
 halt()
 const prev=activeBatch(),[k,...rest]=prev,old=learn.schedule[k],retried=learn.retried||[],events=[]
 if(g>=0){
 const schedule=learn.schedule[k]={...gradePlan(old,g),time:Date.now()}
 if(schedule.mastered){if(fav(k)&&!done(k))S.done.push(k);events.push(eventLog('master',k))}
 if(!g&&rest.length&&!retried.includes(k)){rest.splice(2,0,k);learn.retried=[...retried,k]}
 events.push(eventLog('review',k))
 }
 learn.session=rest;revealed=false;save()
 if(rest.length)paint();else route('list')
 toast((rest.length?'已记录':'本轮结束')+'　撤销')
 const t=q('#toast');t.style.pointerEvents='auto';t.onclick=()=>{
 halt();if(old)learn.schedule[k]=old;else delete learn.schedule[k]
 S.done=S.done.filter(x=>x!==k);learn.session=prev;learn.retried=retried;for(const e of events)undoEvent(e);save();revealed=false;route('cards');toast('已撤销')}
}
function tokens(k){
 const r=item(k)
 return r.words?.length?r.words.map(w=>w.text):JSON.parse(decodeURIComponent(k))[4].match(/[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g)||[]
}
function wordKey(k,index){
 const text=tokens(k)[index],entry=books[item(k).a].dictionary?.[text.toLowerCase()]||{}
 return ['w:'+encodeURIComponent(JSON.stringify([entry.lemma||text.toLowerCase(),entry.sense||''])).replaceAll("'","%27"),{text,meaning:entry.meaning||'',ipa:entry.ipa||''}]
}
function pronounce(k,index){
 halt()
 const r=item(k),word=r.words?.[index]
 if(word?.end>word.start){
 const t=serial
 buffer(k,false).then(buf=>{if(t==serial)sound(buf,word.start,word.end,1,()=>{},t,null,false,word.start)}).catch(()=>toast('暂时无法播放单词'))
 return
 }
 const voice=window.speechSynthesis?.getVoices().find(v=>v.localService&&v.lang.startsWith('en'))
 if(!voice)return toast('没有本机英文语音，请听例句')
 const message=new SpeechSynthesisUtterance(tokens(k)[index])
 message.voice=voice;message.lang=voice.lang;window.speechSynthesis.speak(message)
}
function wordPanel(k,index){
 const [w,info]=wordKey(k,index),data=learn.words[w]||info
 sheet(h(info.text),card('<div class="pad"><h3>'+h(data.ipa||'')+'</h3><input class="search" id="meaning" maxlength="200" placeholder="添加中文释义" value="'+h(data.meaning)+'">'+row(b('读单词',`pronounce('${k}',${index})`,'soft','sound'),b('听例句',`preview('${k}')`,'soft','sound'),b(learn.words[w]?'保存修改':'收藏生词',`saveWord('${k}',${index})`,'primary','star'))+'</div>')+label('原文例句')+card([...new Set([k,...(data.refs||[])])].filter(x=>item(x)).map(x=>go(item(x).text,`jumpExample('${x}')`,titles[item(x).a])).join(''))+(learn.words[w]?row(b('移出生词本',`dropWord('${w}')`,'red'),b('单独复习',`batch(['${w}'])`,'soft')):''))
}
function saveWord(k,i){
 const [w,info]=wordKey(k,i)
 if(!learn.words[w])eventLog('word',w)
 learn.words[w]={...info,meaning:q('#meaning').value,refs:[...new Set([k,...(learn.words[w]?.refs||[])])],time:Date.now()}
 save();closeSheet();paint();toast('已保存生词')
}
function dropWord(w){
 const old=learn.words[w],plan=learn.schedule[w]
 delete learn.words[w];delete learn.schedule[w];save();closeSheet();paint()
 undoMessage('已移出生词本',()=>{learn.words[w]=old;if(plan)learn.schedule[w]=plan;save();paint()})
}
function undoMessage(message,fn){
 toast(message+'　撤销')
 const t=q('#toast');t.style.pointerEvents='auto';t.onclick=()=>{fn();toast('已撤销')}
}
function jumpExample(k){const r=item(k);B=r.a;enter(r.e,r.p,r.i)}
function vocab(){
 sheet('我的生词',row(b('复习生词',"batch(Object.keys(learn.words).filter(w=>ref(w)))",'primary'))+'<input class="search" placeholder="搜索单词、释义或教材" oninput="wordFilter=this.value.toLowerCase();wordRows()"><div id="wordRows"></div>')
 wordFilter='';wordRows()
}
function wordRows(){
 q('#wordRows').innerHTML=card(Object.entries(learn.words).map(([w,v])=>{
 const k=ref(w);if(!k)return ''
 const r=item(k),idx=tokens(k).findIndex((_,i)=>wordKey(k,i)[0]===w)
 if(idx<0||!(v.text+v.meaning+titles[r.a]).toLowerCase().includes(wordFilter))return ''
 return go(h(v.text)+' · '+h(v.meaning),`wordPanel('${k}',${idx})`,learn.schedule[w]?.mastered?'已掌握':titles[r.a])
 }).join('')||label('长按教材中的词，或在句子目录中选词收藏'))
}
function resetEpisode(a){sheet('重置阅读位置',card(names[a].map((n,e)=>go(n,`clearProgress(${a},${e})`)).join('')))}
async function clearProgress(a,e){
 if(!confirm('重置本集阅读位置和完成状态？保留学习记录。'))return
 const tx=db.transaction('progress','readwrite')
 tx.objectStore('progress').delete([books[a].seriesId,books[a].episodes[e].id])
 await ShelfStorage.txDone(tx);if(learn.pages)delete learn.pages[JSON.stringify([books[a].seriesId,books[a].episodes[e].id])];await refresh();closeSheet();paint()
}

function completePage(){
 if(reviewing()||origin)return
 const book=books[B],ep=book.episodes[E],k=JSON.stringify([book.seriesId,ep.id])
 const seen=(learn.pages||={})[k]||=[]
 if(!seen.includes(P))seen.push(P)
 if(Object.keys(ep.pageAudio).every(n=>seen.includes(+n-1))){
 learn.pages[k]=[];remember(true);eventLog('complete',k)
 }else save()
}
