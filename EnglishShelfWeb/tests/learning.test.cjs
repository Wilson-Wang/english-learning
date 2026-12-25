const {test}=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const {day,studySummary,studyDuration}=vm.runInNewContext(
 fs.readFileSync('learning.js','utf8')+'\n({day,studySummary,studyDuration})',
 {document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){}}
)
const entry=(i,type,value=1,grade)=>({date:day(i),type,k:'a',value,grade})
test('local day, period boundaries, streak and rolling comparison',()=>{
 const s=studySummary([entry(-14,'audio',900),entry(-13,'read',60),entry(-7,'voice',60),entry(-6,'listen',90),entry(-2,'round'),entry(-1,'round'),entry(0,'word'),entry(1,'audio',120)],7)
 assert.equal(s.current,90)
 assert.equal(s.previous,120)
 assert.equal(s.streak,2)
 assert.equal(s.daily.size,6)
 assert.equal(s.total('voice'),0)
 assert.equal(s.distinct('round'),1)
 assert.equal(s.total('round'),2)
 assert.equal(day(1,new Date(2024,1,28)),'2024-02-29')
})
test('legacy, out-of-window and positive reviews do not add failed grades',()=>{
 const s=studySummary([entry(-30,'review',1,0),entry(-29,'review',1,0),entry(0,'review'),entry(0,'review',1,2),entry(0,'review',1,0)],1)
 assert.equal(s.failures.get('a'),2)
 assert.equal(s.total('review'),3)
 assert.equal(s.reviewed.size,1)
 assert.equal(s.streak,1)
})
test('duration formatting',()=>{
 assert.deepEqual([0,59.9,125,3600,3720].map(studyDuration),['0 秒','1 分钟','2 分钟 5 秒','1 小时','1 小时 2 分钟'])
})
