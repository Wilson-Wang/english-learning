const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),vm=require('node:vm')
const {baseRules:c,signalScore,validRules}=vm.runInNewContext(fs.readFileSync('discovery.js','utf8')+'\n({baseRules,signalScore,validRules})',{intervals:[1,3,7,14,30,60],document:{addEventListener(){}}})
const evt=(type,date=1,book='a')=>({type,date,ref:encodeURIComponent(JSON.stringify([book]))})
const score=(type,n,usual)=>signalScore(Array(n).fill(evt(type)),c,usual).score
test('manual repeats count once per threshold and adapt to usual listening',()=>{
 assert.equal(score('autoPlay',12),0)
 assert.equal(score('tap',3),3)
 assert.equal(score('tap',9),5)
 assert.equal(score('tap',5,4),3)
 assert.equal(score('retake',5),3)
 assert.equal(signalScore([evt('back'),evt('tap'),evt('tap'),evt('tap')],c).score,5)
})
test('lookups distinguish days and books',()=>{
 assert.equal(score('lookup',1),3)
 assert.equal(score('lookup',3),5)
 assert.equal(signalScore([evt('lookup'),evt('lookup',2,'b')],c).score,12)
})
test('validate version, interval ordering, counts and all weights',()=>{
 assert.ok(validRules(c))
 for(const change of [{version:2},{intervals:[1,1]},{daily:0},{words:-1},{weights:{}},{batch:99},{unknown:1}])assert.ok(!validRules({...c,...change}))
})
