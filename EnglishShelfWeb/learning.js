let lastPrefs='',learn={words:{},schedule:{},events:{},session:null,settingsTime:0},period=7,revealed=false,lastAction=Date.now(),lastTick=Date.now(),pendingSeconds=0,timeKind='',timeKey=''
const packPrefs=()=>({goal:S.goal,cfg:C,mode:S.mode,fav:S.fav,done:S.done,sort:S.sort,playback:S.playback})
const byItem=new Map()
function indexEvent(e){
 if(!byItem.has(e.k))byItem.set(e.k,[])
 byItem.get(e.k).push(e)
}
async function loadLearning(){
 lastPrefs=JSON.stringify(packPrefs());const stored=await ShelfStorage.request(db.transaction('learning').objectStore('learning').get('state'))
 if(stored){learn=stored;tapBaseline=undefined;learn.events=Object.fromEntries((await ShelfStorage.request(db.transaction('events').objectStore('events').getAll())).sort((a,b)=>(a.time||0)-(b.time||0)||(a.order||0)-(b.order||0)).map(({uuid,...v})=>[uuid,v]));S=learn.prefs;C=S.cfg;mode=S.mode;delete learn.prefs;lastPrefs=JSON.stringify(packPrefs())}
 byItem.clear();Object.values(learn.events).forEach(indexEvent)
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
function eventLog(type,k,value=1,grade,details={}){
 const eventId=crypto.randomUUID()
 learn.events[eventId]={date:day(),time:Date.now(),order:byItem.get(k)?.length||0,type,k,value,grade,...details}
 indexEvent(learn.events[eventId])
 const tx=db.transaction('events','readwrite')
 tx.objectStore('events').put({uuid:eventId,...learn.events[eventId]})
 tx.onabort=()=>notify('统计保存失败，请检查可用空间')
 return eventId
}
function undoEvent(uuid){const e=learn.events[uuid];byItem.set(e.k,byItem.get(e.k).filter(x=>x!==e));delete learn.events[uuid];db.transaction('events','readwrite').objectStore('events').delete(uuid)}
function flushTime(){
 if(pendingSeconds>=.1)eventLog(timeKind,timeKey,Math.round(pendingSeconds*10)/10)
 pendingSeconds=0
}
document.addEventListener('pointerdown',()=>lastAction=Date.now(),true)
setInterval(()=>{
 const now=Date.now(),elapsed=Math.min(1200,now-lastTick)/1000;lastTick=now
 const active=isStudy()&&!document.hidden&&!dlg.open&&!wordDialog.open
 const kind=active?(source?(mode===4&&!reviewing()?'listen':'audio'):phase==='录音中'?'voice':view==='read'&&!phase&&mode!==4&&now-lastAction<60000?'read':''):''
 const k=kind?id():''
 if(kind!==timeKind||k!==timeKey||pendingSeconds>=15)flushTime()
 timeKind=kind;timeKey=k
 if(kind)pendingSeconds+=elapsed
},1000)
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushTime();else lastAction=Date.now()})
window.addEventListener('pagehide',flushTime)
let trendType='time',monthOffset=0,weakBatch=[]
const activities={listen:'纯听',audio:'原音播放',voice:'跟读录音',read:'静读估算'}
function studyDuration(seconds){
 const n=Math.round(seconds)
 return [n>=3600?Math.floor(n/3600)+' 小时':'',n>=60&&n%3600>=60?Math.floor(n%3600/60)+' 分钟':'',n<60||n%60&&n<3600?n%60+' 秒':''].filter(Boolean).join(' ')
}
function studySummary(events,n){
 const reviewed=new Set(),daily=new Map(),failures=new Map(),counts=new Map(),keys=new Map()
 const start=day(1-n),today=day(),recent=day(-29)
 for(const e of events){
  if(e.date>today)continue
  const timed=Object.hasOwn(activities,e.type)
  if(timed||['review','round','take','complete'].includes(e.type)){
   if(!daily.has(e.date))daily.set(e.date,{time:0,round:0,review:0})
   const d=daily.get(e.date)
   if(timed)d.time+=e.value
   else if(e.type==='round'||e.type==='review')d[e.type]+=e.value
  }
  if(e.date===today&&e.type==='review')reviewed.add(e.k)
  if(e.date>=recent&&e.type==='review'&&e.grade===0)failures.set(e.k,(failures.get(e.k)||0)+1)
  if(e.date<start)continue
  counts.set(e.type,(counts.get(e.type)||0)+e.value)
  if(!keys.has(e.type))keys.set(e.type,new Set())
  keys.get(e.type).add(e.k)
 }
 const total=t=>counts.get(t)||0,distinct=t=>keys.get(t)?.size||0
 const seconds=i=>daily.get(day(i))?.time||0
 const week=end=>Array.from({length:7},(_,i)=>seconds(end-i)).reduce((a,b)=>a+b,0)
 let streak=0
 while(daily.has(day((daily.has(today)?0:-1)-streak)))streak++
 return {reviewed,daily,failures,total,distinct,streak,current:week(0),previous:week(-7),todayTime:seconds(0)}
}
function editGoal(){
 sheet('每日学习目标',`<form class="pad" onsubmit="event.preventDefault();S.goal=this.minutes.valueAsNumber;save();closeSheet();paint()">
 <label>每天学习多少分钟？<input class="search" name="minutes" type="number" required min="1" max="1440" value="${S.goal??30}"></label>
 ${b('保存目标','void 0','primary')}</form>`)
}
function studyCalendar(daily){
 const now=new Date(),first=new Date(now.getFullYear(),now.getMonth()+monthOffset,1)
 const count=new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
 let cells='一二三四五六日'.split('').map(x=>'<small>'+x+'</small>').join('')
 for(let i=0;i<count;i++){
  const date=day(i,first),d=daily.get(date),min=(d?.time||0)/60
  const level=!d?0:min<10?1:min<30?2:3
  cells+=`<button class="heat${level}" style="${i?'':'grid-column:'+((first.getDay()+6)%7+1)}" ${date>day()?'disabled':''} onclick="toast('${date} · ${studyDuration(d?.time||0)} · 跟读 ${d?.round||0} 轮 · 复习 ${d?.review||0} 次')">${i+1}</button>`
 }
 return card('<div class="pad">'+bar(b('上月','monthOffset--;paint()','teal'),'<strong>'+first.getFullYear()+' 年 '+(first.getMonth()+1)+' 月</strong>'+b('下月',monthOffset?'monthOffset++;paint()':'','teal'))+
 '<div class="calendar">'+cells+'</div>'+sub('颜色由浅到深对应有学习记录、满 10 分钟、满 30 分钟。点日期查看明细。')+'</div>')
}
function reviewInsights(failures){
 const words=Object.keys(learn.words).filter(ref),sentences=S.fav.filter(ref)
 const mastered=k=>done(k)||learn.schedule[k]?.mastered
 const pending=[...words,...sentences].filter(k=>!mastered(k))
 const weak=pending.filter(k=>failures.get(k)>=2||autoReason(k)?.score>=rules().priority).sort((a,b)=>failures.get(b)-failures.get(a))
 const group=(title,items)=>{
  const known=items.filter(mastered).length,newCount=items.filter(k=>!mastered(k)&&!learn.schedule[k]).length
  return '<div class="pad"><strong>'+title+' · '+items.length+'</strong><progress value="'+known+'" max="'+(items.length||1)+'"></progress>'+sub('未复习 '+newCount+' · 巩固中 '+(items.length-known-newCount)+' · 已掌握 '+known)+'</div>'
 }
 const forecast=Array.from({length:7},(_,i)=>{
  const date=day(i+1)
  return '<div><strong>'+pending.filter(k=>learn.schedule[k]?.due===date).length+'</strong><br>'+sub(date.slice(5).replace('-','/'))+'</div>'
 }).join('')
 weakBatch=weak.slice(0,5)
 const left=activeBatch().length
 const action=!left&&weak.length?b('专项复习 · '+Math.min(5,weak.length)+' 条','batch(weakBatch.slice())','primary'):''
 const list=weak.slice(0,5).map(k=>bar(k.startsWith('w:')?h(learn.words[k].text):item(k).text,sub(failures.get(k)?failures.get(k)+' 次':'重点'),'cell')).join('')
 return {weak,html:label('当前掌握情况 · 可用教材')+'<div class="study-grid">'+card(group('生词',words))+card(group('收藏句子',sentences))+'</div>'+
 label('未来 7 天到期 · 按当前计划，不含今天和逾期')+card('<div class="forecast">'+forecast+'</div>')+
 label('薄弱内容 · 重点收藏或近 30 天至少两次「再练练」')+card(bar(sub(weak.length?'共 '+weak.length+' 条，优先练习次数最多的前 5 条'+(left?'，请先完成本轮':''):'暂无重复难点，仅统计已记录评分的复习。'),weak.length?action:'','pad')+list)}
}
function stats(){
 const s=studySummary(Object.values(learn.events),period)
 const {total,distinct,current,previous,todayTime,daily}=s
 const goal=S.goal??30,pct=Math.min(100,Math.floor(todayTime/(goal*60)*100))
 const last=S.last,waiting=due(),left=activeBatch().length,words=waiting.filter(k=>k.startsWith('w:')).length
 const resume=last?`B=${last[0]};enter(${last.slice(1).join(',')})`:"route('home')"
 const review=left?'plan()':'batch(due().slice(0,5))'
 const insights=reviewInsights(s.failures)
 const advice=left?['本轮还有 '+left+' 条，接着上次的进度练习。','继续复习',review]:
 waiting.length?['今天还有 '+waiting.length+' 条可复习，先练一组。','先练 '+Math.min(5,waiting.length)+' 条',review]:
 insights.weak.length?['近期有反复忘记的内容，试试集中回忆。','练习难点','batch(weakBatch.slice())']:
 current&&Array.from({length:7},(_,i)=>daily.get(day(-i))?.round).every(x=>!x)?['近 7 天还没有完成跟读，试着跟读 3 句。','去选课', "route('home')"]:
 pct===100?['今天的目标已完成，可以回顾收藏的句子。','我的练习',"route('list')"]:
 ['距离今日目标还有 '+studyDuration(goal*60-todayTime)+'。',last?'继续学习':'去书架',resume]
 const compare=previous?'较前 7 天 '+(current>previous?'+':'')+Math.round((current/previous-1)*100)+'%':'前 7 天无时长记录'
 const duration=Object.keys(activities).reduce((a,t)=>a+total(t),0)
 const metric=(t,v,detail)=>card('<div class="pad">'+sub(t)+'<h3>'+v+'</h3>'+sub(detail)+'</div>')
 const options=(items,selected,key)=>'<div class="seg">'+items.map(([v,t])=>b(t,`${key}=${key==='period'?v:`'${v}'`};paint()`,selected===v?'yes':'')).join('')+'</div>'
 const series=Array.from({length:period},(_,i)=>{
  const date=day(i+1-period)
  return {date,value:daily.get(date)?.[trendType]||0}
 })
 const peak=Math.max(1,...series.map(x=>x.value))
 const chart=series.map(({date,value},i)=>{
  const text=date+' · '+(trendType==='time'?studyDuration(value):value+(trendType==='round'?' 轮':' 次'))
  return `<button aria-label="${text}" onclick="toast('${text}')"><i style="height:${value/peak*94}px"></i>${period<=7||i%5===0||i===period-1?date.slice(-2):'&nbsp;'}</button>`
 }).join('')
 const distribution=Object.entries(activities).map(([k,t])=>bar(t,sub(studyDuration(total(k))+' · '+(duration?Math.round(total(k)/duration*100):0)+'%'))+`<progress max="${duration||1}" value="${total(k)}"></progress>`).join('')
 return pageHeader('我的学习',b('调整目标','editGoal()','soft','gear'))+'<div class="body narrow dashboard">'+
 '<section class="study-goal">'+progressRing(pct,100,pct+'%')+
 '<div class="review-copy"><h2>今天学习了 '+studyDuration(todayTime)+'</h2>'+
 sub('目标 '+goal+' 分钟 · 连续学习 '+s.streak+' 天 · 累计 '+daily.size+' 天')+'</div>'+
 b(advice[1],advice[2],'primary')+'</section>'+sub(advice[0])+
 '<div class="study-grid">'+card(bar('<div><strong>待复习 '+waiting.length+' 条</strong><br>'+sub('生词 '+words+' · 句子 '+(waiting.length-words))+'<br>'+sub('今日已复习 '+s.reviewed.size+' 条')+'</div>',b(left?'继续本轮':waiting.length?'选一组':'自由练习',left||waiting.length?'plan()':"route('list')",'teal'),'pad'))+
 card(bar(last?'<div><strong>'+titles[last[0]]+'</strong><br>'+sub('第 '+(last[1]+1)+' 集 · 第 '+(last[2]+1)+' 页')+'</div>':'从教材开始',b(last?'继续阅读':'选教材',resume,'teal'),'pad'))+'</div>'+
 label('学习概览')+options([[1,'今天'],[7,'近 7 天'],[30,'近 30 天']],period,'period')+
 '<div class="metrics">'+metric('学习时长',studyDuration(duration),'含静读估算')+metric('跟读句数',distinct('round')+' 句',total('round')+' 轮 · 录音 '+total('take')+' 次')+
 metric('复习条目',distinct('review')+' 条',total('review')+' 次')+metric('新增掌握',total('master')+' 条','含手动标记')+'</div>'+
 label('学习趋势 · 点柱查看数值')+card('<div class="pad">'+options([['time','时长'],['round','跟读轮数'],['review','复习次数']],trendType,'trendType')+'<div class="trend">'+chart+'</div>'+sub('近 7 天日均 '+studyDuration(current/7)+' · '+compare)+'</div>')+
 label('时间分布与积累')+card('<div class="pad">'+distribution+sub('新增生词 '+total('word')+' · 新增收藏 '+total('favorite')+' · 完成 '+distinct('complete')+' 集，共 '+total('complete')+' 次')+'</div>')+
 label('学习日历 · 本地日期')+studyCalendar(daily)+insights.html+
 label('教材总进度')+card(titles.map((t,a)=>{
  const n=eps[a].filter((_,e)=>S.progress[a]?.[e]?.end).length
  return '<div class="pad">'+bar(t,b(n+' / '+eps[a].length+' 集',`openSeries(${a})`,'teal','next'))+`<progress max="${eps[a].length||1}" value="${n}"></progress></div>`
 }).join('')||go('导入教材',"route('home')"))+label('静读按前台最近 60 秒操作估算。跟读轮数只记录流程完成情况。')+'</div>'+nav(2)
}
const intervals=[1,3,7,14,30,60]
function gradePlan(prev={},grade,today=day(),steps=intervals){
 const d=new Date(today+'T12:00:00'),stage=prev.stage||0
 if(!grade)return {stage:Math.max(0,stage-(prev.failed===today?0:1)),due:day(1,d),failed:today}
 if(grade==1||prev.failed===today)return {...prev,stage,mastered:false,due:day(1,d)}
 if(prev.last===today)return prev
 return {stage:Math.min(steps.length,stage+1),due:day(steps[stage]||steps.at(-1),d),last:today,mastered:stage>=steps.length}
}
function examples(w){return learn.words[w].refs.filter(k=>item(k))}
function ref(k){return k.startsWith('w:')?learn.words[k]&&reviewExample(k):fav(k)&&item(k)&&k}
function due(){
 return [...S.fav,...Object.keys(learn.words)].filter(k=>ref(k)&&!done(k)&&!learn.schedule[k]?.mastered&&(learn.schedule[k]?.due||'')<=day()).sort((a,z)=>(learn.schedule[a]?.due||'9999').localeCompare(learn.schedule[z]?.due||'9999'))
}
function activeBatch(){return learn.session?.filter(k=>ref(k))||[]}
function progressRing(value,total,text){
 return `<div class="progress-ring" style="--portion:${total?100*value/total:0}%"><b>${text}</b></div>`
}
function reviewBar(){
 const left=activeBatch().length,waiting=todayQueue()
 const completed=Object.values(learn.events).filter(e=>e.type==='review'&&e.date===day()).length
 const available=due().length,remaining=left||Math.min(Math.max(0,rules().daily-completed),available)
 const count=left||waiting.length
 const message=left?'本轮剩余 '+left+' 条':count?'还有 '+remaining+' 条 · 本组约 '+Math.ceil(count*.6)+' 分钟':
  available?'当前还有 '+available+' 条，可自行选组':'今天没有到期内容，可以自由练习'
 return `<section class="reviewbar">
  ${progressRing(completed,completed+remaining,completed+'/'+(completed+remaining))}
  <div class="review-copy"><h2>今日复习</h2>${sub(message)}</div>
  ${left||available?b(left?'继续复习':count?'开始复习':'选一组',left||!count?'plan()':'batch(todayQueue())','primary','play'):''}
 </section>`
}
function plan(){
 const left=activeBatch()
 if(left.length){reviewHint=false;revealed=false;route('cards');return}
 if(!due().length)return toast('暂无到期条目，可自由复习下方的收藏')
 sheet('想练几条？',card([...new Set([5,10,due().length].filter(n=>n<=due().length))].map(n=>go(n==due().length?'全部 · '+n+' 条':n+' 条',`batch(due().slice(0,${n}))`)).join('')))
}
let undoReview=null
function batch(keys){
 if(!keys.length)return toast('暂无可复习条目')
 if(activeBatch().length&& !confirm('开始新一组？将替换未完成的练习，保留已记录的评分。'))return
 learn.retried=[];learn.session=keys;learn.batchCount=0
 toast('');undoReview=null;reviewHint=false;revealed=false;save();route('cards')
}
function cards(){
 const [k,...rest]=activeBatch(),count=learn.batchCount||0,total=count+rest.length+1
 const w=learn.words[k],r=item(ref(k)),why=autoReason(k)
 const prompt=revealed?r.text:w?cloze(r.k,w.text):r.regions?.length?'看图，试着说出这句话':r.text
 const title=header('今日复习',b('稍后继续',"route('list')",'','back'),undoReview?b('撤销','undoReview()','teal'):'')
 return title+`<div class="review-deck">
  <div class="bar"><progress value="${count}" max="${total}"></progress><b>${count+1} / ${total}</b></div>
  <section class="card stack">
   ${sub(titles[r.a]+' · 第 '+(r.e+1)+' 集 · 第 '+(r.p+1)+' 页')}
   ${!revealed&&r.regions?.length?'<canvas id="review-image" hidden></canvas>':''}
   <h2 class="prompt">${prompt}</h2>
   ${revealed&&w?'<h3 class="teal">'+h(w.text)+' · '+h(savedWord(r.k,k).meaning||'暂无本句释义')+'</h3>':''}
   ${revealed&&why?sub(h(why.reasons.join(' · '))):''}
   ${row(b(revealed?'再听一次':'听原句',`${revealed?'':'reviewHint=true;'}preview('${r.k}')`,'teal','sound'),b('跳过','rateCard(-1)','sub'))}
   ${revealed?row(...['再练练','有点难','记住了'].map((t,i)=>b(t,`rateCard(${i})`,i===2?'primary':i===1?'soft':'red'))):
    b('查看答案',`revealed=true;paint();preview('${r.k}')`,'primary')}
  </section></div>`
}
function rateCard(g){
 halt()
 const prev=activeBatch(),[k,...rest]=prev,old=learn.schedule[k],retried=learn.retried||[],events=[]
 const hinted=reviewHint,wasDone=done(k);reviewHint=false
 if(hinted&&g===2)g=1
 if(g<0)events.push(eventLog('skip',k))
 if(g>=0){
 const steps=personalSteps()
 const schedule=learn.schedule[k]={...gradePlan(old,g,day(),steps),time:Date.now(),reviewed:day()}
 if(!schedule.mastered&&wasDone)S.done=S.done.filter(x=>x!==k)
 if(schedule.mastered){if(fav(k)&&!done(k))S.done.push(k);events.push(eventLog('master',k))}
 if(!g&&!retried.includes(k)){rest.splice(2,0,k);learn.retried=[...retried,k]}
 events.push(eventLog('review',k,1,g,{ref:ref(k),hinted,planned:old?.due,previous:old?.reviewed,next:schedule.due,stage:schedule.stage,steps,config:rules()}))
 }
 const count=learn.batchCount||0
 learn.batchCount=count+1;learn.session=rest;revealed=false;save()
 undoReview=()=>{
  halt();if(old)learn.schedule[k]=old;else delete learn.schedule[k]
  S.done=S.done.filter(x=>x!==k);if(wasDone)S.done.push(k)
  learn.session=prev;learn.retried=retried;learn.batchCount=count
  for(const e of events)undoEvent(e)
  undoReview=null;reviewHint=hinted;revealed=g>=0;save();route('cards');toast('已撤销')
 }
 if(rest.length)paint()
 else{
  const undo=undoReview
  route('list')
  undoMessage('本轮结束',undo)
 }
}
function tokens(k){
 const r=item(k)
 return r.words?.length?r.words.map(w=>w.text):JSON.parse(decodeURIComponent(k))[4].match(/[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g)||[]
}
function wordKey(k,index,legacy=false){
 const r=item(k), words=tokens(k)
 const phrase=r.phrases?.find(p=>index>=p.first && index<=p.last)
 const first=phrase?.first??index, last=phrase?.last??index
 const text=words.slice(first,last+1).join(' ')
 const meaning=phrase?.meaning||r.words?.[index]?.meaning||''
 const entry=books[r.a].dictionary?.[words[index].toLowerCase()]||{}
 const identity=legacy||(!meaning&&!phrase)
  ? [entry.lemma||words[index].toLowerCase(),entry.sense||'']
  : [text.toLowerCase(),phrase?.senseId||r.words?.[index]?.senseId||meaning]
 const key='w:'+encodeURIComponent(JSON.stringify(identity)).replaceAll("'","%27")
 return [key,{text,meaning},{first,last,translation:r.translation}]
}
function undoMessage(message,fn){
 toast(message+'　撤销')
 const t=q('#toast');t.style.pointerEvents='auto';t.onclick=()=>{fn();toast('已撤销')}
}
function jumpExample(k){const r=item(k);B=r.a;enter(r.e,r.p,r.i)}
function savedWord(k,w){
 const list=tokens(k)
 const idx=list.findIndex((_,i)=>wordKey(k,i)[0]===w)
 if(idx>=0)return {idx,meaning:wordKey(k,idx)[1].meaning||learn.words[w].meaning}
 const old=list.findIndex((text,i)=>wordKey(k,i,true)[0]===w||text.toLowerCase()===learn.words[w].text.toLowerCase())
 return {idx:old,meaning:old<0?learn.words[w].meaning:wordKey(k,old)[1].meaning||learn.words[w].meaning}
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
 }
 save()
}
