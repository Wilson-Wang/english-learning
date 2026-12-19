let zoom=1,panX=0,panY=0,lastPaper,locked=false,tapDelay,wake,lastBreak=Date.now(),highlightIndex=-1
function positionPaper(box){
 const frame=box.parentElement
 const x=Math.max(0,(box.offsetWidth*zoom-frame.clientWidth)/2),y=Math.max(0,(box.offsetHeight*zoom-frame.clientHeight)/2)
 panX=Math.max(-x,Math.min(x,panX));panY=Math.max(-y,Math.min(y,panY))
 box.style.transform=`translate(${panX}px,${panY}px) scale(${zoom})`
}
function attachPage(box){
 if(lastPaper!==canvas){lastPaper=canvas;zoom=1;panX=panY=0}
 clearTimeout(tapDelay);tapDelay=null
 const rows=lines[page()]
 function region(r,i,w){
 const el=document.createElement('span')
 el.className=w==null?'region':'word-hit'
 el.dataset.line=i
 if(w!=null)el.dataset.word=w
 const [x,y,a,z]=r
 el.style.cssText=`left:${x*100}%;top:${y*100}%;width:${a*100}%;height:${z*100}%`
 box.append(el)
 }
 rows.forEach((r,i)=>{r.regions?.forEach(rect=>region(rect,i));r.words?.forEach((w,j)=>region(w.rect,i,j))})
 positionPaper(box);highlightIndex=-1;syncHighlight()
 const points=new Map()
 let first,hold,moved=false,distance=0,scale,ignore=false
 box.oncontextmenu=e=>e.preventDefault()
 box.onpointerdown=e=>{
 e.preventDefault()
 box.setPointerCapture(e.pointerId)
 points.set(e.pointerId,e)
 clearTimeout(hold)
 if(points.size==2){
 moved=true;ignore=true;clearTimeout(tapDelay);tapDelay=null
 const [a,z]=points.values();distance=Math.hypot(a.clientX-z.clientX,a.clientY-z.clientY)||1;scale=zoom;return
 }
 first=e;moved=false;ignore=false
 if(e.target.dataset.line!=null)hold=setTimeout(()=>{
 if(!box.isConnected)return
 ignore=true;const {line,word}=e.target.dataset
 if(word!=null)wordPanel(sentenceKey(B,E,P,+line),+word)
 else sentenceMenu(+line)
 },480)
 }
 box.onpointermove=e=>{
 if(!points.has(e.pointerId))return
 const prior=points.get(e.pointerId);points.set(e.pointerId,e)
 if(points.size==2){const [a,z]=points.values();zoom=Math.min(4,Math.max(1,scale*Math.hypot(a.clientX-z.clientX,a.clientY-z.clientY)/distance));positionPaper(box);return}
 if(Math.hypot(first.clientX-e.clientX,first.clientY-e.clientY)>8){clearTimeout(hold);moved=true}
 if(moved&&zoom>1&&!ignore){panX+=e.clientX-prior.clientX;panY+=e.clientY-prior.clientY;positionPaper(box)}
 }
 box.onpointercancel=()=>{clearTimeout(hold);points.clear();ignore=true}
 box.onpointerup=e=>{
 clearTimeout(hold);points.delete(e.pointerId)
 if(ignore)return
 if(moved){
 const dx=e.clientX-first.clientX
 if(zoom===1&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(e.clientY-first.clientY))move(dx<0?1:-1)
 return
 }
 if(tapDelay){
 clearTimeout(tapDelay);tapDelay=null;tapDelay=null
 const rect=box.getBoundingClientRect()
 zoom=zoom>1?1:2;panX=rect.left+rect.width/2-e.clientX;panY=rect.top+rect.height/2-e.clientY
 positionPaper(box);return
 }
 const line=first.target.dataset.line
 tapDelay=setTimeout(()=>{tapDelay=null;if(!box.isConnected)return;if(line==null)toggle();else point(+line)},250)
 }
}
function point(i){halt();I=i;remember();if(seg())start();else demo()}
function syncHighlight(){
 if(view!='read'||mode==4)return
 let n=I
 if(source?.whole)n=lines[page()].findIndex(r=>r.start<=source.position()&&source.position()<r.end)
 else if(!seg()&&!phase)n=-1
 if(n===highlightIndex)return
 highlightIndex=n
 document.querySelectorAll('.region').forEach(el=>el.classList.toggle('lit',+el.dataset.line===n))
 const target=q('.region.lit')
 if(zoom>1&&target){
 const frame=q('.paperbox').getBoundingClientRect(),r=target.getBoundingClientRect()
 if(r.top<frame.top||r.bottom>frame.bottom||r.left<frame.left||r.right>frame.right){
 panY+=frame.top+frame.height/2-r.top-r.height/2;panX+=frame.left+frame.width/2-r.left-r.width/2;positionPaper(q('.paper'))
 }
 }
}
setInterval(syncHighlight,75)
const readerOrientation = matchMedia('(orientation: landscape)')
let readerFrame
function fitReader() {
 cancelAnimationFrame(readerFrame)
 readerFrame = requestAnimationFrame(() => {
  const viewport = window.visualViewport
  if (viewport && viewport.scale !== 1) return
  document.documentElement.style.setProperty('--reader-height', (viewport?.height || innerHeight) + 'px')
  const paper = q('.paper')
  if (paper) positionPaper(paper)
 })
}
readerOrientation.addEventListener('change', () => {
 clearTimeout(tapDelay)
 tapDelay = null
 zoom = 1
 panX = panY = 0
 fitReader()
})
window.addEventListener('resize', fitReader)
window.visualViewport?.addEventListener('resize', fitReader)
window.addEventListener('pageshow', fitReader)
fitReader()
function sentenceMenu(i){
 const k=sentenceKey(B,E,P,i)
 sheet('第 '+(i+1)+' 句',card('<div class="pad">'+row(...tokens(k).map((text,j)=>b(h(text),`wordPanel('${k}',${j})`,'soft')))+label('轻点单词查看释义或加入生词本')+row(star(k),b('听这句',`closeSheet();step(${i}-I);demo()`,'primary','play'),b('跟读',`closeSheet();mode=2;C.unit=0;step(${i}-I,true)`,'soft'))+'</div>'))
}
function directory(){
 const rows=lines[page()]
 sheet('页面与句子',row(b('上一页',P?'closeSheet();move(-1,false)':''),`<input type="number" min="1" max="${eps[B][E].length}" id="jump" inputmode="numeric" value="${P+1}">`,b('跳转',"jumpPage()",'primary'),b('下一页',P+1<eps[B][E].length?'closeSheet();move(1,false)':''))+
 label('点文字听原音，点「选词」收藏生词')+card(rows.map((r,i)=>`<div class="cell ${i===I?'selected':''}">${b(h(r.text),`closeSheet();point(${i})`,'fill')}${b('选词',`sentenceMenu(${i})`,'teal')}</div>`).join('')||label('本页没有对应音频')))
}
function jumpPage(){const n=+q('#jump').value;if(!Number.isInteger(n)||n<1||n>eps[B][E].length)return toast('请填写有效页码');closeSheet();move(n-1-P,false)}
function readerTools(){
 const sentence=q('.coach .sentence')
 if(sentence){sentence.onclick=()=>sentenceMenu(I);sentence.setAttribute('role','button');sentence.tabIndex=0}
 const count=q('.coach .row span.teal')
 if(count){count.onclick=directory;count.setAttribute('role','button')}

 const title=q('#study header>div:nth-child(2)')
 title.onclick=directory;title.setAttribute('role','button');title.tabIndex=0
 const coach=q('.coach')
 if(coach){
 const splitter=document.createElement('button');splitter.className='splitter';splitter.ariaLabel='调整练习区宽度'
 splitter.onpointerdown=e=>{splitter.setPointerCapture(e.pointerId)}
 splitter.onpointermove=e=>{if(splitter.hasPointerCapture(e.pointerId)){C.panel=Math.round(Math.min(52,Math.max(31,100-e.clientX/innerWidth*100)));document.body.style.setProperty('--panel',C.panel+'%')}}
 splitter.onpointerup=save;splitter.ondblclick=()=>{C.panel=38;save();applyDisplay()}
 coach.before(splitter)
 }
 if(mode==4){
 const deck=q('.deck'),btn=document.createElement('button')
 btn.textContent=locked?'长按解锁':'锁定控制'
 q('#study').classList.toggle('locked',locked)
 btn.className='unlocked soft'
 let handle
 btn.onpointerdown=()=>{if(locked)handle=setTimeout(()=>{locked=false;paint()},800)}
 btn.onpointerup=btn.onpointercancel=()=>clearTimeout(handle)
 btn.onclick=()=>{if(!locked&&btn.isConnected){locked=true;paint()}}
 deck.append(btn)
 }
 for(const [index,delta] of [[0,-5],[3,5]]){
 const el=q('footer .row')?.children[index];if(!el)continue
 let timer,held=false
 const action=el.onclick
 el.onpointerdown=()=>{held=false;timer=setTimeout(()=>{if(!source)return;held=true;const old=source;old.onended=null;old.stop();old.resumeAt(Math.min(old.limit-.01,Math.max(old.begin,old.position()+delta)))},500)}
 el.onpointerup=el.onpointercancel=el.onpointerleave=()=>clearTimeout(timer)
 el.onclick=e=>{if(!held)action.call(el,e)}
 }
}
function extras(){
 sheet('显示与播放辅助',card([
 ['深色外观','dark'],['跟随系统外观','system'],['学习时保持常亮','awake'],['每 20 分钟提醒休息','breaks'],['录音结束自动裁剪静音','trim'],['读完自动停止录音','silence'],['回听录音音量均衡','gain'],['对比时先听录音','mineFirst']
 ].map(([name,k])=>b(name+'<i class="switch"></i>',`C.${k}=!C.${k};save();extras();applyDisplay()`,'cell '+(C[k]?'yes':''),'',name)).join(''))+label('我的录音回听速度')+row(...[.75,1,1.2].map(v=>b(v+'×',`C.voiceRate=${v};save();extras()`,(C.voiceRate||1)==v?'primary':'soft'))))
}
function applyDisplay(){
 document.body.classList.toggle('night',C.system?matchMedia('(prefers-color-scheme: dark)').matches:!!C.dark)
 document.body.style.setProperty('--panel',(C.panel||38)+'%')
}
setInterval(async()=>{
 if(isStudy()&&!document.hidden){
 if(C.breaks&&Date.now()-lastBreak>1200000){toast('休息一下，看看远处吧');lastBreak=Date.now()}
 if(C.awake&&navigator.wakeLock&&!wake){
 try{wake=await navigator.wakeLock.request('screen');wake.onrelease=()=>wake=null}
 catch{C.awake=false;save();toast('设备未允许常亮')}
 }
 }else lastBreak=Date.now()
 if(wake&&(!isStudy()||!C.awake))await wake.release()
},5000)
navigator.mediaDevices?.addEventListener('devicechange',()=>{if(isStudy()&&(source||stream))fail('音频设备已变化，请点击继续')})

