'use strict';
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),test=require('node:test');
const {choices,sketch,quoteText}=require('../js/iron-gate-hinge-options.js');
test('original hinge, fixing and load-bearing wheel illustrations',()=>{
 for(const key of Object.keys(choices)){
  assert.match(sketch(key),/^<svg/);assert.doesNotMatch(sketch(key),/<image|https?:\/\/[^"]+\.(png|jpe?g)/i);
 }
 for(const key of ['rocker','bracket'])assert.equal((sketch(key).match(/r="19"/g)||[]).length,2);
 assert.notEqual(sketch('rocker'),sketch('bracket'));
});
test('quote preferences are idempotent and drop incompatible choices',()=>{
 const hinge=quoteText('Sizes','lorry','holdfast',null);
 assert.match(hinge,/Lorry-style.*embedded holdfast/);
 const all=quoteText(hinge,'lorry','holdfast','rocker');
 assert.equal(all,quoteText(all,'lorry','holdfast','rocker'));
 assert.match(quoteText(all,null,null,'bracket'),/^Sizes \| Hardware preferences: Sliding wheels: Bracket/);
 assert.equal(quoteText(all,null,null,null),'Sizes');
});
test('hardware bundle is scoped to relevant gate pages',()=>{
 const page=id=>fs.readFileSync(path.join(__dirname,'../products/iron-gates/',id+'.html'),'utf8');
 for(const p of ['cnc-mixed-louver-iron-gate','cnc-louver-privacy-gate','iron-entrance-door','double-swing-iron-gate','sliding-swing-iron-gate','sliding-iron-gate'])assert.match(page(p),/iron-gate-hinge-options.js/);
 assert.doesNotMatch(page('vertical-privacy-screen'),/iron-gate-hinge-options.js/);
});
