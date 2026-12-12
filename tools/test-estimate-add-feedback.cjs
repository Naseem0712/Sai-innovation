const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const read=path=>readFileSync(join(__dirname,'..',path),'utf8');

test('successful adds animate once without opening or shifting the estimate panel',()=>{
 const source=read('js/calculator-mobile-ux.js');
 const from=source.indexOf(' var estimatePulseQueued = false;');
 const to=source.indexOf(' var cartUiWired = false;',from);
 assert.ok(from>=0 && to>from);
 const raf=[], calls=[];
 let motion=false, open=false, visible=true;
 const sticky={getClientRects:()=>visible?[{}]:[],
  animate:(frames,options)=>{calls.push({frames,options});return {cancel(){}};}};
 const global={...sticky,getClientRects:()=>[{}]};
 const doc={getElementById:()=>({classList:{contains:()=>open}}),
  querySelector:selector=>selector.includes('calcStickyBar')?sticky:global};
 const win={matchMedia:()=>({matches:motion}),requestAnimationFrame:fn=>raf.push(fn)};
 const schedule=new Function('window','document','SHEET_OPEN',source.slice(from,to)+'\nreturn scheduleEstimatePulse;')(win,doc,'is-open');
 schedule();schedule();
 assert.equal(raf.length,1);
 raf.shift()();
 assert.equal(calls.length,1);
 assert.equal(calls[0].options.duration,430);
 assert.equal(calls[0].frames[0].transform,'scale(1)');
 assert.equal(calls[0].frames.at(-1).transform,'scale(1)');
 assert.equal(open,false);
 open=true;schedule();raf.shift()();assert.equal(calls.length,1);
 open=false;motion=true;schedule();assert.equal(raf.length,0);
 motion=false;visible=false;schedule();raf.shift()();assert.equal(calls.length,2);
});
test('automatic open removed from window, MINIMUL and catalogue saves; explicit estimate action remains',()=>{
 for(const path of ['js/domal-weos-preview.js','js/calculator/minimul-configurator.js','js/catalog-quick-calc.js']){
  assert.doesNotMatch(read(path),/WoodenMaxQuote\??\.openCart\(/);
 }
 assert.match(read('js/calculator-mobile-ux.js'),/viewBtn.addEventListener\('click', function \(\) \{\s*openSheet\(\)/);
 assert.match(read('js/calculator-mobile-ux.js'),/e\.detail\.event === 'ProductAdded'\) scheduleEstimatePulse/);
});
