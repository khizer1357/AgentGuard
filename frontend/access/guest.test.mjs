import assert from 'node:assert/strict'
import {workspace} from './guest.mjs'
const calls=[]
async function send(url,init) {
  calls.push(url)
  assert.ok(url === '/api/tests/api' || url === '/api/tests/browser/generate')
  if(calls.length===3) return Response.json({detail:'Wait'}, {status:429})
  return Response.json({passed:calls.length===1,latency:.3,actual_status:200})
}
const client = ()=>workspace(send,'https://sample.invalid')
const a=client(), b=client()
async function go(path,body) {
  const r=await a('/api/'+path,body && {method:'POST',body:JSON.stringify(body)})
  assert.ok(r.ok)
  return r.json()
}
const s=await go('suites',{name:'Smoke'})
const c=await go('suites/'+s.id+'/cases',{name:'Check',test_type:'api',configuration:{url:'sample'}})
assert.equal((await go('suites'))[0].total_cases,1)
assert.equal((await go('suites/'+s.id+'/run',{})).quality_gate_passed,true)
const failed=await go('cases/'+c.id+'/run',{})
assert.equal((await go('runs/'+failed.run_id)).passed,false)
assert.equal((await go('analytics/summary'))[0].pass_rate,50)
assert.equal((await go('analytics/regressions')).length,2)
assert.equal((await a('/api/suites/'+s.id+'/run',{method:'POST'})).status,429)
assert.equal((await go('runs?limit=1&offset=1'))[0].passed,true)
for (const route of ['runs','suites']) assert.deepEqual(await (await b('/api/'+route)).json(),[])
await go('tests/browser/generate',{requirement:'Task'})
assert.equal(calls.length,4)
console.log('Guest history, suite limits, quality gates and tab isolation passed.')
