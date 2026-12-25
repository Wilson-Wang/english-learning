// Run from EnglishShelfWeb with Playwright available.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL})
 try{
  const p=await browser.newPage({viewport:{width:1024,height:768},hasTouch:true,serviceWorkers:'block'})
  p.setDefaultTimeout(4000)
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({path:'英语书架.html',contentType:'text/html'}):r.abort())
  await p.goto('http://localhost/')
  const click=name=>p.getByRole('button',{name,exact:true}).click()
  await click('学习')
  await click('调整目标')
  await p.locator('[name=minutes]').fill('20')
  await click('保存目标')
  await p.locator('#file').setInputFiles('tests/fixtures/series-a.zip')
  await p.waitForFunction(()=>books.length===1)
  await p.evaluate(()=>{
   const k=sentenceKey(0,0,0,0)
   S.fav=[k];B=E=P=I=0;remember(true)
   eventLog('listen',k,900);eventLog('review',k,1,0);eventLog('review',k,1,0)
   save()
  })
  await p.reload()
  await click('学习')
  assert.match(await p.locator('.study-goal').innerText(),/75%/)
  await click('近 30 天')
  await click('复习次数')
  assert.equal(await p.locator('.trend button').count(),30)
  await click('上月');await click('下月')
  for(const width of [1024,768,375]){
   await p.setViewportSize({width,height:810})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
   if(process.env.PREVIEW){
    for(const y of [0,680,1350,2050]){
     await p.evaluate(y=>window.scrollTo(0,y),y)
     await p.screenshot({path:process.env.PREVIEW+width+'-'+y+'.png'})
    }
   }
  }
  await click('先练 1 条')
  await click('稍后继续')
  await click('学习')
  await click('继续本轮')
  await click('跳过')
  await click('学习')
  await click('专项复习 · 1 条')
  assert.equal(await p.locator('.prompt').innerText(),'Hello.')
  await p.evaluate(()=>rateCard(0))
  assert.equal(await p.locator(".prompt").innerText(),"Hello.")
  await p.evaluate(()=>rateCard(2))
  await click('学习')
  assert.equal(await p.locator('.forecast strong').first().innerText(),'1')
  await click('继续阅读')
  assert.equal(await p.evaluate(()=>view),'read')
  assert.deepEqual(errors,[])
  console.log('Learning dashboard passed')
 } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
