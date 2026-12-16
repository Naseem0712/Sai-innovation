'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {input,draftGeometry,elevation,accepts}=require('../js/woodenmax-louver-gate.js');
const sample={width:'12',height:'7',unit:'ft',movement:'folding',orientation:'vertical',pattern:'mixed',gap:'63',wall:'3',fold:'3:3',slidingWidth:'8',installationRegion:'none'};
test('all control choices map to a bounded server estimate',()=>{
 const p=input(sample,'champagne');
 assert.deepEqual(p,{widthMm:3658,heightMm:2134,movement:'folding',orientation:'vertical',pattern:'mixed',clearGapMm:63,outerWallMm:3,coated:true,installationRegion:'none',foldingLeft:3,foldingRight:3});
 assert.equal(input({...sample,gap:'40'},'black'),null);
 assert.equal(input({...sample,movement:'combo',slidingWidth:'11'},'black'),null);
 assert.equal(input({...sample,movement:'combo',slidingWidth:'8'},'none').coated,false);
 assert.equal(input({...sample,movement:'combo',slidingWidth:'8'},'black').slidingWidthMm,2438);
});
test('the initial preview preserves clear gaps and selectable face widths throughout',()=>{
 const p=input({...sample,movement:'sliding',orientation:'horizontal',wall:'2.5'},'white');
 const g=draftGeometry(p),l=g.leaves[0];
 assert.equal(g.outerFaceMm,75);assert.equal(g.outerWallMm,2.5);
 assert.deepEqual(l.bars.slice(0,4).map(b=>b.faceMm),[25,50,100,25]);
 assert.ok(l.bars.every(b=>b.depthMm===38&&b.wallMm===1.6&&b.lengthMm===l.innerWidthMm));
 for(let i=1;i<l.bars.length;i++)assert.ok(Math.abs(l.bars[i].offsetMm-l.bars[i-1].offsetMm-l.bars[i-1].faceMm-63)<1e-8);
 assert.match(elevation(p,g,'white'),/3658|3,658/);
 assert.match(elevation(p,g,'white'),/<circle/);
 const f=input({...sample,pattern:'uniform'},'black');
 const folds=draftGeometry(f);
 assert.equal(folds.leaves.length,6);
 assert.ok(folds.leaves[0].bars.every(b=>b.faceMm===25&&b.depthMm===50&&b.wallMm===1.5));
 assert.doesNotMatch(elevation(f,folds,'black'),/<circle/);
});
test('stale or missing amounts cannot enter the estimate',()=>{
 const p=input(sample,'black'), bar=draftGeometry(p);
 const r={...p,geometry:bar,gateWeightKg:250,billableGateWeightKg:287.5,gateAmount:51750,coatingAmount:0,hingesAmount:9000,wheelsAmount:0,supplyTotal:60750};
 assert.ok(accepts(r,p));
 assert.ok(!accepts({...r,clearGapMm:38},p));
 assert.ok(!accepts({...r,gateAmount:null},p));
});
test('the new calculator replaces the old generic one only on selected non-photo layouts',()=>{
 const page=s=>fs.readFileSync(path.resolve(__dirname,'../products/iron-gates/',s+'.html'),'utf8');
 for(const n of ['folding-privacy-gate','sliding-swing-iron-gate']){
  const h=page(n);assert.match(h,/data-custom-louver/);assert.match(h,/woodenmax-louver-gate.js/);
  assert.doesNotMatch(h,/iron-gate-configurator\.js/);
  assert.match(h,/value="63"/);assert.match(h,/value="3:3"/);
 }
 for(const n of ['cnc-mixed-louver-iron-gate','cnc-louver-privacy-gate','double-swing-iron-gate','sliding-iron-gate'])
  assert.doesNotMatch(page(n),/data-custom-louver/);
});
