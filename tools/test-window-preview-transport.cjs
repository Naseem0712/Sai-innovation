const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');

function transport(steps) {
  let count = 0;
  const limits = [];
  const window = {};
  vm.runInNewContext(fs.readFileSync('js/window-preview-transport.js','utf8'),{
    window, AbortController, clearTimeout:()=>{},
    setTimeout:(_fn,ms)=>limits.push(ms),
    fetch:(_url,o)=>steps[count++](o)
  });
  return {get:window.woodenMaxWindowJson,calls:()=>count,limits};
}
const ok = v => ({ok:true,json:async()=>v});
test('window transport gives slow valid responses over the old eight-second limit time to finish', async()=>{
  const a = transport([async()=>ok({price:40113.53})]);
  assert.deepEqual(await a.get('/preview'),{price:40113.53});
  assert.deepEqual(a.limits,[20000]);
});
test('window transport retries an upstream 503 once, without changing the selection',async()=>{
  const a = transport([o=>{assert.equal(o.body,'exact configuration');return {ok:false,status:503}},
    o=>{assert.equal(o.body,'exact configuration');return ok({svg:true});}]);
  assert.deepEqual(await a.get('/preview',{body:'exact configuration'}),{svg:true});
  assert.deepEqual(a.limits,[20000,18000]);
});
test('window transport never retries a rejected or a superseded selection', async()=>{
  const rejected = transport([()=>({ok:false,status:422})]);
  await assert.rejects(rejected.get('/preview'),{status:422});
  assert.equal(rejected.calls(),1);
  const controller = new AbortController();
  const cancelled = transport([o=>{
    controller.abort();
    assert.equal(o.signal.aborted,true);
    throw new Error('Aborted');
  }]);
  await assert.rejects(cancelled.get('/preview',{signal:controller.signal}),/Aborted/);
  assert.equal(cancelled.calls(),1);
});
