const assert=require('node:assert/strict');
const {estimate,drawing,packCuts,SHEET_SQFT,PANEL_WIDTHS}=require('../js/hpl-iron-gate-calculator');
const F=304.8;
const base={w:8*F,h:6*F,mode:'swing',covered:100,orientation:'horizontal'};
const s=estimate(base);
assert.equal(s.count,2);
assert.equal(s.sheetPrice,2*SHEET_SQFT*450);
assert.equal(s.purchasedKg,56);
assert.equal(+s.installedKg.toFixed(4),+(s.coveredSqft*28/(8*(3+4/12))).toFixed(4));
assert.equal(s.subtotal,null);
assert.match(drawing(base,s),/data-pivot-layout="h0 [^"]*h1/);
assert.equal(estimate({...base,w:3100}),null);
const c={...base,w:3600,h:1800,slide:2400,mode:'combo',covered:65,outer:3,inner:1.6,rate:220};
const q=estimate(c);
assert.equal(q.wheelLoad,null);
assert.equal(q.subtotal,null);
assert.match(drawing(c,q),/data-sliding-demo="gate/);
const r=estimate({...c,grilleKg:0});
assert.equal(r.wheelSets,1);
assert.equal(r.extraWheels,0);
assert(r.subtotal>q.sheetPrice);
assert.equal(estimate({...c,grilleKg:1100}).wheelSets,2);
assert(estimate({...c,grilleKg:1100}).extraWheels>0);
const f={...base,mode:'fold',split:'2:2',covered:65};
const t=estimate(f);
assert.equal(t.widths.length,4);
assert(t.count>=1);
assert(t.stock.used<t.a, 'open grille does not count as HPL cut area');
assert.equal(estimate({...f,covered:1}).sheetPrice,14400, 'a small cut still bills one full sheet');
assert.equal(packCuts([{length:500,span:300},{length:600,span:300}], x=>x.length,0),1,'reuse same-sheet offcut');
assert.equal(packCuts([{length:1600,span:700},{length:1600,span:700}],x=>x.length,0),2,'area alone cannot fit the two shapes');
assert(PANEL_WIDTHS.includes(t.stock.inches));
for(const panelWidth of PANEL_WIDTHS){
  const x=estimate({...base,panelWidth});
  assert.equal(x.stock.inches,panelWidth);
  assert(s.count<=x.count);
  for(const layout of x.stock.regions){
    layout.courses.slice(0,-2).forEach(w=>assert.equal(w,panelWidth*25.4));
    assert(layout.courses.every(w=>w<=panelWidth*25.4));
    assert(Math.abs(layout.courses.reduce((a,b)=>a+b,0)+5*(layout.courses.length-1)-layout.across)<1e-6);
    assert(Math.abs(layout.runs.reduce((a,b)=>a+b,0)+5*(layout.runs.length-1)-layout.main)<1e-6);
  }
}
assert(estimate({...base,w:3000,h:1800}).alternate<=estimate({...base,w:3000,h:1800,panelWidth:24}).count);
assert.equal(t.hardware.length,1,'hinged bifold must not bill overhead hardware');
assert.equal(estimate({...f,foldMode:'overhead'}).hardware[2][1],2900);
assert.match(drawing(f,t),/data-fold-layout="h0 [^"]* L\|h2 [^"]* R\|h3/);
console.log('PASS HPL stock, installed/purchased weight, hinge layouts, incomplete budget guard, track and wheel thresholds');
