let reviewHint=false,localSpeechEnabled=false
const supportsLocalSpeech=window.SpeechRecognition?.available&&'processLocally' in SpeechRecognition.prototype&&!navigator.userAgent.includes('HeadlessChrome')
function personalSteps(){
 const c=rules(),recent=Object.values(learn.events).filter(e=>e.type==='review'&&e.date>=day(-30)&&e.previous&&e.previous<e.date).slice(-50)
 if(recent.length<12)return c.intervals
 const success=recent.filter(e=>e.grade===2&&!e.hinted).length/recent.length
 const factor=success<.7?.75:success>.9?1.2:1
 return c.intervals.map(n=>n===1?1:Math.max(1,Math.round(n*factor)))
}
function reviewExample(k){
 const refs=examples(k)
 return refs[(byItem.get(k)||[]).filter(e=>e.type==='review').length%refs.length]
}
function cloze(k,text){
 const raw=unpackKey(k)[4]
 const pattern=new RegExp('\\b'+text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replaceAll(' ','\\s+')+'\\b','gi')
 return pattern.test(raw)?h(raw.replace(pattern,'____')):'听提示，想一想这个词'
}
function quizSource(){
 const events=Object.values(learn.events),today=day()
 if(events.some(e=>e.date===today&&['miss','recall','assisted'].includes(e.type)))return
 return events.findLast(e=>e.date===today&&e.type==='seen'&&!fav(e.k)&&item(e.k)&&tokens(e.k).length>=2)?.k
}
let quiz
function quickQuiz(){
 const k=quizSource()
 if(!k)return
 const list=tokens(k),index=list.reduce((j,t,i)=>t.length>list[j].length?i:j,0)
 const [key,info]=wordKey(k,index)
 const choices=[...new Set(list.filter(t=>!info.text.toLowerCase().split(' ').includes(t.toLowerCase())))].slice(0,2)
 choices.splice(Math.floor(Math.random()*(choices.length+1)),0,info.text)
 quiz={k,key,info,choices}
 sheet('今天的小挑战',card('<div class="pad stack">'+sub('回忆今天读过的故事，补全空缺。')+
 '<h2>'+cloze(k,info.text)+'</h2><canvas id="quizImage" hidden style="width:100%;max-height:30vh;object-fit:contain"></canvas>'+
 (choices.length>1?row(...choices.map((t,i)=>b(h(t),`chooseAnswer(${i})`,'soft'))):'')+
 row(b('听原句',`quiz.hint=true;preview('${k}')`,'soft'),b('看答案','quizAnswer()','primary'))+'</div>'))
 quizPicture(item(k),q('#quizImage'))
}
async function quizPicture(r,target){
 if(!r.regions?.length)return
 const book=books[r.a],ep=book.episodes[r.e]
 let doc
 try{
  const file=await ShelfStorage.getAsset(db,book.generation,ep.pdf,book.episodeAssets[ep.id])
  const pdf=await window.pdfReady
  doc=await pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),useSystemFonts:true}).promise
  const sheet=await doc.getPage(r.p+1),size=sheet.getViewport({scale:1})
  const viewport=sheet.getViewport({scale:800/Math.max(size.width,size.height)})
  const top=Math.min(...r.regions.map(box=>box[1]))
  const crop=top>.55&&ep.pageSentences[r.p+1].length===1
  target.width=viewport.width;target.height=viewport.height*(crop?top:1)
  const ctx=target.getContext('2d')
  await sheet.render({canvasContext:ctx,viewport}).promise
  if(!crop)for(const box of r.regions)ctx.fillRect(box[0]*target.width,box[1]*target.height,box[2]*target.width,box[3]*target.height)
  target.hidden=false
 }catch{target.replaceWith('插图不可用，请听原句')}finally{if(doc)await doc.destroy()}
}
function chooseAnswer(i){
 const correct=quiz.choices[i]===quiz.info.text
 finishQuiz(correct)
 sheet(correct?'答对了':'再看一遍',card('<div class="pad stack"><h2>'+item(quiz.k).text+'</h2>'+sub(h(quiz.info.meaning))+b('听原句',`preview('${quiz.k}')`,'primary')+'</div>'))
}
function quizAnswer(){
 sheet('想起来了吗？',card('<div class="pad stack"><h2>'+item(quiz.k).text+'</h2>'+sub(h(quiz.info.meaning))+
 row(b('没想起来','finishQuiz(false)','soft'),b('想起来了','finishQuiz(true)','primary'))+'</div>'))
}
function finishQuiz(ok){
 const {k,key,info,hint}=quiz
 eventLog(ok?(hint?'assisted':'recall'):'miss',key,1,undefined,{ref:k,info,hinted:!!hint})
 consider(key);closeSheet();paint()
}
// Use only an already installed local recognizer. Never start a remote session.
async function localReader(stream,k){
 const Engine=window.SpeechRecognition
 const track=stream.getAudioTracks()[0]
 try{
  if(track.readyState!=='live')return
  const reader=new Engine()
  reader.processLocally=true;reader.lang='en-US'
  reader.onresult=e=>{
   if(!item(k))return
   const heard=e.results[0][0].transcript.toLowerCase().match(/[a-z0-9'’]+/g)||[]
   const list=tokens(k),missing=[]
   for(const [i,t] of list.entries()){
    const j=heard.indexOf(t.toLowerCase())
    if(j<0)missing.push(i);else heard.splice(j,1)
   }
   if(!missing.length||missing.length>list.length/2)return
   for(const i of missing){
    const [key,info]=wordKey(k,i)
    eventLog('speech',key,1,undefined,{ref:k,info})
    consider(key)
   }
  }
  reader.onerror=e=>eventLog('speechError',k,1,undefined,{error:e.error})
  reader.start(track)
 }catch(e){eventLog('speechError',k,1,undefined,{error:e.name})}
}
async function toggleLocalReader(){
 if(!localSpeechEnabled){
  try{
   if(await SpeechRecognition.available({langs:['en-US'],processLocally:true})!=='available')
    return toast('设备没有可用的本机英语模型，继续使用跟读录音')
  }catch{return toast('无法启用本机英语识别')}
 }
 localSpeechEnabled=!localSpeechEnabled;discoveryPanel()
}
