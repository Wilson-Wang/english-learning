// ZIP STORE keeps recordings as Blob slices. Only one audio entry is read at a time.
async function zipFiles(files){
 const pieces=[],central=[]
 let offset=0
 function header(size,fields){
 const dv=new DataView(new ArrayBuffer(size))
 for(const [at,n,wide] of fields)if(wide)dv.setUint32(at,n,true);else dv.setUint16(at,n,true)
 return dv.buffer
 }
 if(files.length>=65535)throw Error('文件数超过 ZIP 上限')
 for(const [path,blob] of files){
 const name=new TextEncoder().encode(path),checksum=await ShelfCore.crc(blob),size=blob.size
 const local=header(30,[[0,0x04034b50,1],[4,20],[14,checksum,1],[18,size,1],[22,size,1],[26,name.length]])
 pieces.push(local,name,blob)
 central.push(header(46,[[0,0x02014b50,1],[4,20],[6,20],[16,checksum,1],[20,size,1],[24,size,1],[28,name.length],[42,offset,1]]),name)
 offset+=30+name.length+size
 }
 const directory=new Blob(central)
 if(offset+directory.size>=0xffffffff)throw Error('备份超过标准 ZIP 容量，未生成文件')
 return new Blob([...pieces,directory,header(22,[[0,0x06054b50,1],[8,files.length],[10,files.length],[12,directory.size,1],[16,offset,1]])],{type:'application/zip'})
}
let backupURL
function backupPanel(){
 if(backupURL)URL.revokeObjectURL(backupURL)
 if(navigator.storage?.persist)navigator.storage.persist().catch(()=>toast('当前设备未允许持久存储，请保留备份'))
 sheet('备份与恢复',label('一个 ZIP 包含进度、收藏、生词、复习、统计、偏好和全部最新录音。原教材需另行导入。')+
 card(go('导出学习数据','exportAll()')+go('导入学习数据',"q('#restoreFile').click()"))+
 '<input id="restoreFile" type="file" accept=".zip,application/zip" hidden onchange="restoreAll(this.files[0]);this.value=\'\'">'+
 label('教材约 '+(books.reduce((sum,x)=>sum+(x.bytes||0),0)/1048576).toFixed(1)+' MB（仅新导入） · 录音 '+space())+label('上次生成备份 · '+(learn.lastExport?new Date(learn.lastExport).toLocaleString():'暂无'))+
 '<div id="backupResult"></div>')
}
async function exportAll(){
 const panel=q('#backupResult')
 panel.textContent='正在整理本机数据…'
 try{
 flushTime()
 const progress=await ShelfStorage.request(db.transaction('progress').objectStore('progress').getAll())
 const files=[],takes=[]
 for(const [k,{blob,time,duration}] of Object.entries(clips)){
 const file='audio/'+takes.length+'.bin'
 takes.push({k,time,duration,type:blob.type,file});files.push([file,blob])
 }
 const data={version:1,app:'EnglishShelf',created:Date.now(),progress,takes,state:{...learn,prefs:packPrefs()}}
 files.unshift(['learning.json',new Blob([JSON.stringify(data)])])
 const zip=await zipFiles(files)
 if(!panel.isConnected)return
 if(backupURL)URL.revokeObjectURL(backupURL)
 backupURL=URL.createObjectURL(zip)
 learn.lastExport=Date.now();save()
 const name='EnglishShelf-'+day()+'.zip'
 panel.innerHTML=label('备份已生成，请保存到「文件」并核对文件大小。')+`<a class="primary download" download="${name}" href="${backupURL}">保存一个 ZIP · ${(zip.size/1024).toFixed()} KB</a>`
 const file=new File([zip],name,{type:zip.type})
 if(navigator.canShare?.({files:[file]})){
 const share=document.createElement('button');share.textContent='分享或存储到文件';share.onclick=()=>navigator.share({files:[file]}).catch(e=>{if(e.name!='AbortError')toast('请使用上方保存链接')});panel.append(share)
 }
 }catch(e){panel.textContent='导出失败 · '+e.message}
}
function checkBackup(data){
 const check=x=>{if(!x)throw Error('备份数据格式无效')}
 const num=n=>Number.isFinite(n)&&n>=0
 const record=v=>v&&typeof v==='object'&&!Array.isArray(v)
 function sentence(k){
 const t=JSON.parse(decodeURIComponent(k))
 return Array.isArray(t)&&t.length===5&&typeof t[0]==='string'&&typeof t[1]==='string'&&Number.isInteger(t[2])&&t[2]>0&&Number.isInteger(t[3])&&t[3]>=0&&typeof t[4]==='string'&&encodeURIComponent(JSON.stringify(t)).replaceAll("'","%27")===k
 }
 const safe=k=>typeof k==='string'&&(k.startsWith('w:')?/^w:%5B[A-Za-z0-9%_.!()*~-]+%5D$/.test(k):sentence(k))
 check(data.app==='EnglishShelf'&&data.version===1&&Array.isArray(data.takes)&&Array.isArray(data.progress))
 const st=data.state,p=st.prefs
 if(st.batchCount!=null)check(Number.isSafeInteger(st.batchCount)&&st.batchCount>=0)
 if(st.rules)check(validRules(st.rules)&&num(st.ruleTime))
 if(p.goal!==undefined)check(Number.isInteger(p.goal)&&p.goal>=1&&p.goal<=1440)
 if(st.pages!=null){
 check(record(st.pages))
 for(const [k,pages] of Object.entries(st.pages))check(Array.isArray(JSON.parse(k))&&Array.isArray(pages)&&pages.every(Number.isInteger))
 }
 check(record(st.events)&&record(st.words)&&record(st.schedule)&&num(st.settingsTime)&&[0,1,2,3,4].includes(p.mode)&&[0,1,2].includes(p.sort))
 check(Array.isArray(p.fav)&&Array.isArray(p.done)&&[...p.fav,...p.done].every(sentence))
 check(Array.isArray(p.playback)&&p.playback.length===5&&p.playback.every(x=>num(x.speed)&&x.speed>=.5&&x.speed<=1.5&&num(x.gap)&&x.gap<=5&&typeof x.chain==='boolean'))
 check(record(p.cfg)&&Object.values(p.cfg).every(v=>num(v)||typeof v==='boolean')&&Object.keys(defaults).every(k=>typeof p.cfg[k]===typeof defaults[k]))
 for(const [w,v] of Object.entries(st.words))check(w.startsWith('w:')&&safe(w)&&typeof v.text==='string'&&typeof v.meaning==='string'&&v.refs.every(sentence)&&num(v.time))
 for(const [k,v] of Object.entries(st.schedule))check(safe(k)&&num(v.stage)&&typeof v.due==='string'&&num(v.time))
 for(const [k,v] of Object.entries(st.events))check(/^[0-9a-f-]{36}$/.test(k)&&typeof v.date==='string'&&num(v.value)&&typeof v.type==='string')
 for(const e of Object.values(st.events)){
 if(e.ref)check(sentence(e.ref))
 if(e.info)check(typeof e.info.text==='string'&&typeof e.info.meaning==='string')
 if(['lookup','seen','tap','back','retake','miss','speech','auto','reactivate'].includes(e.type))check(safe(e.k))
 if(e.type==='lookup')check(e.ref&&e.info)
 if(e.type==='rules')check(validRules(e.config))
 if(['auto','reactivate'].includes(e.type))check(Array.isArray(e.reasons)&&e.reasons.every(v=>typeof v==='string')&&num(e.score))
 }
 for(const list of [st.session,st.retried])check(list==null||Array.isArray(list)&&list.every(safe))
 for(const x of data.progress)check(typeof x.seriesId==='string'&&typeof x.episodeId==='string'&&Number.isInteger(x.page)&&x.page>0&&num(x.time??0)&&num(x.sentence??0)&&num(x.pageCount??0)&&(x.pageCount??0)<=100000&&Number.isInteger(x.pageCount??0)&&Number.isInteger(x.sentence??0))
 data.takes.forEach((r,i)=>check(sentence(r.k)&&r.file==='audio/'+i+'.bin'&&num(r.time)&&num(r.duration)&&typeof r.type==='string'))
}
async function restoreAll(file){
 if(!file)return
 const panel=q('#backupResult')
 panel.textContent='正在校验备份…'
 try{
 const entries=await ShelfCore.readZip(file)
 async function entry(name){
 const e=entries.get(name)
 if(!e||e.method!==0)throw Error('请使用应用导出的完整学习数据 ZIP')
 return ShelfCore.readEntry(file,e)
 }
 const data=JSON.parse(await (await entry('learning.json')).text())
 checkBackup(data)
 const free=await navigator.storage?.estimate?.()
 const required=data.takes.reduce((sum,r)=>sum+(entries.get(r.file)?.size||0),0)
 if(free?.quota&&free.quota-free.usage<required)throw Error('空间不足，请清理后重试')
 const takes=[]
 for(const r of data.takes){
 const blob=await entry(r.file)
 if(!clips[r.k]||clips[r.k].time<r.time)takes.push([r.k,{time:r.time,duration:r.duration,blob:new Blob([await blob.arrayBuffer()],{type:r.type})}])
 }
 const old=await ShelfStorage.request(db.transaction('progress').objectStore('progress').getAll())
 const progress=data.progress.filter(x=>!old.some(o=>o.seriesId===x.seriesId&&o.episodeId===x.episodeId&&(o.time||0)>=(x.time||0)))
 const st=data.state,p=st.prefs
 const chosen=st.settingsTime>=learn.settingsTime?p:packPrefs()
 const pages={...st.pages,...learn.pages}
 for(const x of progress){
  const id=JSON.stringify([x.seriesId,x.episodeId])
  if(st.pages?.[id])pages[id]=st.pages[id]
 }
 const loaded={...learn,pages,prefs:{...chosen,fav:[...new Set([...S.fav,...p.fav])],done:[...new Set([...S.done,...p.done])]},events:{...st.events,...learn.events},words:{...learn.words},schedule:{...learn.schedule},session:learn.session?.length?learn.session:st.session,batchCount:learn.session?.length?learn.batchCount:st.batchCount,retried:learn.session?.length?learn.retried:st.retried,settingsTime:Math.max(st.settingsTime,learn.settingsTime)}
 if(st.ruleTime>(learn.ruleTime||0)){loaded.rules=st.rules;loaded.ruleTime=st.ruleTime}
 for(const field of ['words','schedule'])for(const [k,v] of Object.entries(st[field])){
 const local=learn[field][k]
 if(!local||local.time<v.time)loaded[field][k]=v
 if(local&&field==='words')loaded.words[k]={...loaded.words[k],refs:[...new Set([...v.refs,...local.refs])]}
 }
 const unmatched=new Set([...p.fav,...data.takes.map(r=>r.k),...Object.values(st.words).flatMap(v=>v.refs)].filter(k=>!item(k)))
 if(!panel.isConnected)return; if(!confirm(`合并备份？更新 ${progress.length} 条进度、${takes.length} 条录音。包内有 ${p.fav.length} 条收藏、${Object.keys(st.words).length} 个生词，${unmatched.size} 句待关联。统计去重，设置和录音采用较新记录。`)){panel.textContent='已取消';return}
 const tx=db.transaction(['learning','takes','progress','events'],'readwrite')
 const complete=ShelfStorage.txDone(tx)
 tx.objectStore('learning').put({...loaded,events:undefined},'state')
 for(const [uuid,event] of Object.entries(st.events))if(!learn.events[uuid])tx.objectStore('events').put({...event,uuid})
 for(const [k,v] of takes)tx.objectStore('takes').put(v,k)
 for(const x of progress)tx.objectStore('progress').put(x)
 await complete
 await loadLearning();await refresh();closeSheet();route('prefs');toast('恢复完成')
 }catch(e){panel.textContent='恢复失败 · '+e.message}
}
