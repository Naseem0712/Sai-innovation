'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {input,draftGeometry,elevation,accepts}=require('../js/woodenmax-louver-gate.js');
const sample={width:'12',height:'7',unit:'ft',movement:'folding',orientation:'vertical',pattern:'mixed',gap:'63',wall:'3',fold:'3:3',slidingWidth:'8',installationRegion:'none'};
test('all control choices map to a bounded server estimate',()=>{
 const p=input(sample,'champagne');
 assert.deepEqual(p,{widthMm:3658,heightMm:2134,movement:'folding',orientation:'vertical',pattern:'mixed',clearGapMm:63,outerWallMm:3,coated:true,installationRegion:'none',handle:'standard',hardwarePolicy:'20261216-heavy',foldingLeft:3,foldingRight:3});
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
 const r={...p,geometry:bar,gateWeightKg:250,handleHeightMm:914.4,handleWeightKg:45,handleWeightPerLeafKg:7.5,gateAmount:51750,coatingAmount:0,hingesAmount:9000,wheelsAmount:0,supplyTotal:60750};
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

test('folding sliding is independent: 50 mm frame, overhead gear and one bolt per leaf',()=>{
 const counts={'1:1':1,'1:2':1,'1:3':2,'1:4':2,'2:2':2,'3:3':2};
 for(const [fold,wheelCount] of Object.entries(counts)){
  const p=input({...sample,fold,movement:'folding-sliding',wall:'4'},'black');
  const g=draftGeometry(p),leaves=fold.split(':').map(Number).reduce((a,b)=>a+b);
  assert.equal(p.outerWallMm,3);assert.equal(g.outerFaceMm,50);assert.equal(g.leaves.length,leaves);
  assert.equal(g.leaves[0].innerWidthMm,g.leaves[0].widthMm-100);
  assert.equal((elevation(p,g,'black').match(/<circle/g)||[]).length,wheelCount);
  const data={...p,geometry:g,gateWeightKg:200,handleHeightMm:914.4,handleWeightKg:7.5*leaves,handleWeightPerLeafKg:7.5,gateAmount:41400,coatingAmount:7000,
              hingesAmount:1500*leaves,wheelsAmount:550*wheelCount,supplyTotal:70000,
              topTrackLengthMm:p.widthMm,topTrackBillableLengthFt:20,topTrackAmount:4000,wheelCount,towerBoltCount:leaves,towerBoltAmount:1500*leaves};
  assert.ok(accepts(data,p));assert.ok(!accepts({...data,towerBoltCount:leaves-1},p));
 }
 assert.equal(input({...sample,fold:'2:3',movement:'folding-sliding'},'black'),null);
 assert.equal(input({...sample,fold:'1:1',movement:'folding'},'black'),null);
 const page=fs.readFileSync(path.resolve(__dirname,'../products/iron-gates/bifold-iron-door.html'),'utf8');
 assert.match(page,/value="folding-sliding" selected/);
});

test('handle variants and narrower mobile artwork stay separate from pricing',()=>{
 const p=input({...sample,movement:'sliding',handle:'full-height'},'white');
 assert.equal(p.handle,'full-height');
 const g=draftGeometry(p), svg=elevation(p,g,'white',true);
 assert.ok(!svg.includes('viewBox="0 0 720 405"'));
 assert.match(svg,/mm<\/text>/);
 assert.doesNotMatch(fs.readFileSync(path.resolve(__dirname,'../js/woodenmax-louver-gate.js'),'utf8'),/Billable steel weight/);
});

test('wide slider and pending extra wheels use the revised limits',()=>{
 const wide=input({...sample,width:'30',movement:'sliding'},'black');
 assert.ok(wide.widthMm>6096);
 assert.equal(input({...sample,width:'12',movement:'swing'},'black'),null);
 assert.ok(input({...sample,width:'10',movement:'swing'},'black'));
 assert.equal(input({...sample,width:'12',movement:'combo',slidingWidth:'6'},'black'),null);
 assert.ok(input({...sample,width:'12',movement:'combo',slidingWidth:'7'},'black'));
 const data={...wide,geometry:draftGeometry(wide),gateWeightKg:1250,gateAmount:250000,coatingAmount:0,hingesAmount:0,
              wheelsAmount:null,heavyWheelSetCount:2,extraWheelSetCount:2,extraWheelsAmount:null,supplyTotal:null,
              handleHeightMm:914.4,handleWeightKg:7.5,handleWeightPerLeafKg:7.5};
 assert.ok(accepts(data,wide));
 assert.ok(!accepts({...data,extraWheelSetCount:0},wide));
});

test('adds a complete gate snapshot with exact amounts, louver section cut lengths and brand',()=>{
 const {pricedQuote}=require('../js/woodenmax-louver-gate.js');
 const p=input({...sample,movement:'sliding',width:'30'},'black');
 const v={...p,geometry:draftGeometry(p),gateWeightKg:300,gateAmount:62100,coatingAmount:10500,
   hingesAmount:0,wheelsAmount:3500,supplyTotal:87234.56,installationAmount:5000,handleHeightMm:914.4,handleWeightKg:7.5,handleWeightPerLeafKg:7.5};
 const labels={title:'Custom sliding gate',key:'bifold-iron-door',url:'/products/iron-gates/bifold-iron-door#gate-configurator',
               orientation:'Vertical',movement:'Sliding',selection:{customLouver:true}};
 const detail=[['Opening','9,144 × 2,134 mm'],['Outer frame','75 × 75 × 3 mm'],['Track + SS304 rail','₹11,134.56']];
 const result=pricedQuote(p,v,detail,labels,'data:example');
 assert.equal(result.exactAmount,92234.56);assert.equal(result.gateEstimate.drawing,'data:example');
 assert.equal(result.qty,1);
 assert.ok(result.details.some(x=>x.label==='Hollow pipe brand'&&x.value.includes('APL Apollo or Tata')));
 assert.ok(result.details.some(x=>x.label==='Marking note'&&x.value.includes('not every cut piece')));
 assert.ok(result.details.some(x=>x.label==='Infill 25 × 38 × 1.6 mm'&&x.value.includes('1,984 mm')));
 assert.ok(result.details.some(x=>x.label==='Infill 100 × 38 × 1.6 mm'&&x.value.includes('pc')));
 const incomplete={...v,supplyTotal:null,wheelsAmount:null,extraWheelSetCount:1};
 assert.equal(pricedQuote(p,incomplete,detail,labels,'data:example'),null);
});
