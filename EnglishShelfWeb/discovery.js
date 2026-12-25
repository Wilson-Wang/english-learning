// 每项权重只在触发条件首次成立时计入当日分数。
const baseRules={
 version:1,intervals,window:14,threshold:5,priority:8,
 words:5,sentences:3,highlights:2,daily:15,batch:5,
 weights:{lookup:3,again:2,crossDay:5,crossBook:4,tap:3,repeat:2,back:2,retake:3,miss:6,recall:3,speech:2}
}
function rules(){return learn.rules||baseRules}
function validRules(x){
 const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
 return x?.version===1&&Object.keys(x).length===Object.keys(baseRules).length&&
 Array.isArray(x.intervals)&&x.intervals.length>=1&&x.intervals.length<=15&&
 x.intervals.every((n,i)=>integer(n,1,365)&&(!i||n>x.intervals[i-1]))&&
 integer(x.window,1,90)&&integer(x.threshold,1,100)&&integer(x.priority,x.threshold,200)&&
 integer(x.daily,1,100)&&integer(x.batch,1,x.daily)&&
 ['words','sentences','highlights'].every(k=>integer(x[k],0,50))&&
 x.weights&&Object.keys(x.weights).length===Object.keys(baseRules.weights).length&&
 Object.keys(baseRules.weights).every(k=>integer(x.weights[k],0,50))
}
function changeRules(x){
 if(!validRules(x))return toast('配置无效，请核对版本、权重、数量与递增的间隔天数')
 learn.rules=JSON.parse(JSON.stringify(x))
 learn.ruleTime=Date.now();delete learn.scanned
 eventLog('rules','',1,undefined,{config:x})
 save();discoveryPanel();toast('已更新，已有到期日保持不变')
}
async function importRules(file){
 if(!file)return
 if(file.size>16384)return toast('请选择分析包中的算法配置.json')
 let x
 try{x=JSON.parse(await file.text())}catch{return toast('无法读取 JSON 配置')}
 changeRules(x)
}
const unpackKey=k=>JSON.parse(decodeURIComponent(k))
function signalScore(history,config,usual=0){
 const w=config.weights,reasons=[],byDate=new Map(),booksSeen=new Set()
 let score=0
 function add(n,label){score+=n;reasons.push(label)}
 for(const e of history){
  if(!byDate.has(e.date))byDate.set(e.date,{})
  const counts=byDate.get(e.date)
  counts[e.type]=(counts[e.type]||0)+1
  if(e.type==='lookup')booksSeen.add(unpackKey(e.ref)[0])
 }
 let days=0,tapDays=0
 const start=Math.max(3,Math.ceil(usual+1))
 for(const c of byDate.values()){
  if(c.lookup){if(!days++)add(w.lookup,'查词');if(c.lookup>=2)add(w.again,'同日再查')}
  if(c.tap>=start){tapDays++;add(w.tap,'反复点读')}
  if(c.tap>=start+2)add(w.repeat,'多次加听')
  if(c.back)add(w.back,'回到上句')
  if(c.retake>=3)add(w.retake,'主动重录')
  if(c.miss)add(w.miss,'抽查未通过')
  if(c.recall)add(-w.recall,'独立回忆')
  if(c.speech>=2)add(w.speech,'多次读音差异')
 }
 if(days>1||tapDays>1)add(w.crossDay,'跨日重复')
 if(booksSeen.size>1)add(w.crossBook,'跨教材查词')
 return {score:Math.max(0,score),reasons:[...new Set(reasons)],usual}
}
function historyFor(k){
 const since=day(1-rules().window),list=[]
 for(const e of byItem.get(k)||[]){
  if(e.date<since||e.date>day())continue
  if(['dismiss','auto','master','reactivate'].includes(e.type))list.length=0
  if(['lookup','tap','retake','back','miss','recall','speech'].includes(e.type))list.push(e)
 }
 return list
}
let tapBaseline
function usualTaps(){
 if(tapBaseline?.date===day())return tapBaseline.value
 const counts=new Map(),since=day(-14)
 for(const e of Object.values(learn.events))if(e.date>=since&&e.date<day()&&['seen','tap'].includes(e.type)){
  const key=e.date+e.k
  counts.set(key,(counts.get(key)||0)+(e.type==='tap'?1:0))
 }
 const value=counts.size<20?0:Math.min(6,[...counts.values()].reduce((s,n)=>s+n,0)/counts.size)
 tapBaseline={date:day(),value};return value
}
function dailyRoom(){
 const c=rules(),today=day(),room={words:c.words,sentences:c.sentences,highlights:c.highlights}
 let left=c.daily
 for(const e of Object.values(learn.events))if(e.date===today){
  if(e.type==='auto')room[e.group]--
  if(e.type==='review')left--
 }
 const recent=Object.values(learn.events).filter(e=>e.date>=day(-6)&&e.type==='review').slice(-15)
 if(recent.length>=6&&recent.filter(e=>e.grade===0).length>=recent.length/2)left=Math.min(left,Math.ceil(c.daily/3))
 return {...room,left:left-due().length}
}
function observe(type,k,word){
 if(view!=='read'||origin)return
 const key=word?.key||k
 eventLog(type,key,1,undefined,{ref:k,info:word?.info})
 consider(key)
}
function consider(k){
 const history=historyFor(k),word=k.startsWith('w:'),latest=history.at(-1)
 if(!latest||latest.type==='recall')return
 const refs=[...new Set(history.map(e=>e.ref).filter(x=>x&&item(x)))]
 if(!refs.length)return
 const existing=learn.words[k],stored=word?existing:fav(k)
 if(existing&&refs.some(r=>!existing.refs.includes(r))){
  existing.refs=[...new Set([...existing.refs,...refs])];existing.time=Date.now();save()
 }
 const mastered=done(k)||learn.schedule[k]?.mastered
 if(stored&&!mastered)return
 const result=signalScore(history,rules(),word?0:usualTaps())
 if(mastered&&(latest.type==='lookup'||result.score>=rules().threshold)){
  S.done=S.done.filter(x=>x!==k)
  learn.schedule[k]={stage:0,due:day(),time:Date.now()}
  eventLog('reactivate',k,1,undefined,result);save();return
 }
 if(stored||result.score<rules().threshold)return
 const info=history.findLast(e=>e.info)?.info
 if(word&&!info)return
 autoAdd(k,word?'words':'sentences',result,refs,info)
}
function autoAdd(k,group,result,refs,info){
 const room=dailyRoom()
 if(room[group]<=0||room.left<=0)return false
 if(info)learn.words[k]={...info,refs,time:Date.now()}
 else S.fav.unshift(k)
 delete learn.schedule[k]
 eventLog(info?'word':'favorite',k)
 eventLog('auto',k,1,undefined,{...result,group,refs,config:rules()})
 save();return true
}
function discoveryPage(){
 if(view!=='read'||origin)return
 const rows=lines[page()]||[]
 if(!rows.length)return
 const today=day(),first=sentenceKey(B,E,P,0)
 if(byItem.get(first)?.some(e=>e.date===today&&e.type==='seen'))return
 rows.forEach((_,i)=>{
  const k=sentenceKey(B,E,P,i)
  eventLog('seen',k,1,undefined,{ref:k})
 })
}
function collectHighlights(events){
 const blocked=new Set(events.filter(e=>e.type==='dismiss').map(e=>e.k))
 for(const e of events.slice().reverse()){
  if(e.type!=='seen'||e.date!==day())continue
  const k=e.k,r=item(k)
  if(!r)continue
  const phrase=r.phrases?.[0]
  const pattern=/\b(look after|all of a sudden|once upon a time|would you like|what if|as soon as|used to|so .+ that|have to|in front of|how about|let['’]s|can you|could you|as .+ as)\b/i.exec(unpackKey(k)[4])
  if(!phrase&&!pattern&&r.highlight!==true)continue
  const [key,info]=phrase&&!r.highlight?wordKey(k,phrase.first):[k]
  if(learn.words[key]){
   const word=learn.words[key]
   if(!word.refs.includes(k)){word.refs.push(k);word.time=Date.now();save()}
   continue
  }
  if(blocked.has(key)||fav(key))continue
  const reason=info?'教材短语':r.highlight?'教材精选':'实用句型 · '+pattern[0]
  if(!autoAdd(key,'highlights',{score:0,reasons:[reason]},[k],info))break
 }
}
function autoReason(k){
 const e=(byItem.get(k)||[]).findLast(e=>['dismiss','auto','reactivate'].includes(e.type))
 return e&&e.type!=='dismiss'?e:null
}
function todayQueue(){
 const c=rules(),events=Object.values(learn.events).filter(e=>e.date===day())
 const left=Math.max(0,c.daily-events.filter(e=>e.type==='review').length)
 const skip=new Set(events.filter(e=>e.type==='skip').map(e=>e.k))
 const priority=new Set(due().filter(k=>autoReason(k)?.score>=c.priority))
 return due().filter(k=>!skip.has(k)).sort((a,b)=>priority.has(b)-priority.has(a)).slice(0,Math.min(c.batch,left))
}
let shelfDay
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&view==='home'&&shelfDay&&shelfDay!==day())paint()
})
function shelfReminder(){
 shelfDay=day()

 const events=Object.values(learn.events),since=day(1-rules().window)
 if(learn.scanned!==day()){
  for(const k of new Set(events.filter(e=>e.date>=since&&['tap','lookup','retake','back','miss','speech'].includes(e.type)).map(e=>e.k))){
   consider(k)
  }
  learn.scanned=day();save()
 }
 collectHighlights(events)
 if(learn.snooze===day())return ''
 const pending=activeBatch(),keys=pending.length?pending:todayQueue()
 if(keys.length)return b((pending.length?'继续复习':'今日复习')+'<span>'+keys.length+'</span>',
  pending.length?'plan()':'batch(todayQueue())','today','clock',pending.length?'继续复习':'开始今日复习')
 if(quizSource())return b('抽查一句','quickQuiz()','today challenge','clock')
 return !due().length&&events.some(e=>e.type==='review'&&e.date===day())?b('今日已完成',"route('list')",'today','done'):''
}
function todayMenu(){
 const hidden=learn.snooze===day()
 sheet('今日学习',card((quizSource()?go('抽查一句','quickQuiz()','故事填空'):'')+
  go(hidden?'显示今日复习':'今天先阅读',`learn.snooze=${hidden?"''":"day()"};save();closeSheet();paint()`,hidden?'恢复提醒':'暂缓提醒')+
  go('查看学习情况',"route('stats')")))
}
function discoveryPanel(){
 const c=rules(),log=Object.values(learn.events),changes=Object.entries(learn.events).filter(([,e])=>e.type==='rules').map(([uuid,e])=>({...e,uuid}))
 const recent=log.filter(e=>['auto','reactivate'].includes(e.type)&&ref(e.k)&&autoReason(e.k)===e).reverse()
 sheet('自动收藏与复习',label('最近自动收藏 · '+recent.length)+card(recent.slice(0,30).map(e=>
 bar('<div><strong>'+(learn.words[e.k]?h(learn.words[e.k].text):item(e.k).text)+'</strong><br>'+sub(h(e.reasons.join(' · '))+' · '+e.score+' 分')+'</div>',b('移除',`dismissAuto('${e.k}')`,'soft'),'pad')).join('')||label('查词、主动点读和重录会自动积累线索'))+
 label('近 '+c.window+' 天 · '+c.threshold+' 分收藏 · '+c.priority+' 分优先')+
 card('<div class="pad">每天最多新增 '+c.words+' 个词、'+c.sentences+' 个句子、'+c.highlights+' 条精选。每日推荐 '+c.daily+' 条以内，每组 '+c.batch+' 条。<br>复习间隔 '+c.intervals.join(' / ')+' 天</div>'+
 (supportsLocalSpeech?
 go('本机英语识别（实验）','toggleLocalReader()',localSpeechEnabled?'本次已开':'未开'):label('设备未提供离线英语识别，仍可录音和分析重录次数'))+
 go('导入算法配置',"q('#rulesFile').click()")+go('恢复默认','changeRules(baseRules)')+
 '<input hidden type="file" id="rulesFile" accept=".json" onchange="importRules(this.files[0]);this.value=\'\'">'+
 changes.slice(-5).reverse().map(e=>go('恢复 '+new Date(e.time).toLocaleString(),`changeRules(learn.events['${e.uuid}'].config)`)).join('')))
}
function dismissAuto(k){
 eventLog('dismiss',k)
 delete learn.words[k];delete learn.schedule[k]
 S.fav=S.fav.filter(x=>x!==k);S.done=S.done.filter(x=>x!==k)
 save();discoveryPanel()
}
