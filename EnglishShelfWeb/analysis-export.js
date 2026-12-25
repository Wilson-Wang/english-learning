let reportURL
function analysisPanel(){
 sheet('导出学习分析',label('包含所选期间的行为、原句与复习明细，以及当前掌握状态和算法配置。无录音和教材文件。')+
 card([7,30,90,0].map(n=>go(n?'近 '+n+' 天':'全部历史',`exportAnalysis(${n})`)).join(''))+'<div id="reportResult"></div>')
}
function csvFile(rows){
 const cell=v=>{
  const s=String(v??'')
  return '"'+(/^\s*[=+@-]/.test(s)&&typeof v!=='number'?"'":'')+s.replaceAll('"','""')+'"'
 }
 return new Blob(['\ufeff',rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'})
}
function analysisFiles(n){
 const end=day(),start=n?day(1-n):'',files=[]
 const events=Object.entries(learn.events).filter(([,e])=>e.date>=start&&e.date<=end).map(([uuid,e])=>({uuid,...e}))
 const csv=(name,rows)=>files.push([name+'.csv',csvFile(rows)])
 const json=(name,x)=>files.push([name+'.json',new Blob([JSON.stringify(x,null,2)])])
 const daily=studySummary(events, n||36500).daily
 const reviews=events.filter(e=>e.type==='review'),added=events.filter(e=>e.type==='auto')
 const text=k=>k.startsWith('w:')?learn.words[k]?.text||JSON.parse(decodeURIComponent(k.slice(2)))[0]:unpackKey(k)[4]
 csv('学习概览',[['开始','截至','有效秒数','学习天数','查词','自动收藏','复习次数','独立记住','应用版本'],[start||'全部',end,[...daily.values()].reduce((s,d)=>s+d.time,0),daily.size,events.filter(e=>e.type==='lookup').length,added.length,reviews.length,reviews.filter(e=>e.grade===2&&e.hinted===false).length,'__VERSION__']])
 csv('每日学习记录',[['日期','有效秒数','跟读轮次','复习次数'],...[...daily].sort(([a],[b])=>a.localeCompare(b)).map(([d,x])=>[d,x.time,x.round,x.review])])
 for(const [name,keys] of [['单词',Object.keys(learn.words)],['句子',S.fav]]){
  csv(name+'掌握情况',[['标识','内容','释义','已掌握','阶段','下次复习','例句来源'],...keys.map(k=>{
   const s=learn.schedule[k],w=learn.words[k]
   return [k,text(k),w?.meaning,!!(done(k)||s?.mastered),s?.stage||0,s?.due,JSON.stringify((w?.refs||[k]).map(unpackKey))]
  })])
 }
 csv('自动收藏记录',[['日期','标识','内容','分组','分数','依据'],...added.map(e=>[e.date,e.k,text(e.k),e.group,e.score,e.reasons.join('、')])])
 csv('复习历史',[['日期','标识','内容','计划日期','上次复习','间隔天数','提示','评分 0再练 1有点难 2记住','下次复习'],...reviews.map(e=>[e.date,e.k,text(e.k),e.planned,e.previous,e.previous?(Date.parse(e.date)-Date.parse(e.previous))/86400000:'',e.hinted,e.grade,e.next])])
 json('学习行为明细',{version:1,build:BUILD,start,end,books:books.map(book=>({id:book.seriesId,title:book.title,episodes:book.episodes.map(({id,title})=>({id,title}))})),events:events.map(e=>({...e,context:e.ref?unpackKey(e.ref):e.k?.startsWith('%5B')?unpackKey(e.k):undefined}))})
 json('算法配置',rules())
 return files
}
async function exportAnalysis(n){
 const out=q('#reportResult')
 out.textContent='正在整理本机数据…'
 try{
  flushTime()
  const blob=await zipFiles(analysisFiles(n))
  if(!out.isConnected)return
  if(reportURL)URL.revokeObjectURL(reportURL)
  reportURL=URL.createObjectURL(blob)
  const name='英语学习分析_'+day()+'_'+(n?n+'天':'全部')+'.zip'
  out.innerHTML=`<a class="primary download" download="${name}" href="${reportURL}">保存分析 ZIP · ${Math.ceil(blob.size/1024)} KB</a>`
  const file=new File([blob],name,{type:blob.type})
  if(navigator.canShare?.({files:[file]})){
   const share=document.createElement('button')
   share.textContent='分享或存储到文件'
   share.onclick=()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')toast('请使用保存链接')})
   out.append(share)
  }
 }catch(e){out.textContent='生成失败 · '+e.message}
}
