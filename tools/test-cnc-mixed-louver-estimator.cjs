'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),test=require('node:test'),path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const {config,elevation}=require('../js/mixed-gate-estimator.js');
test('8–20 ft and combo split validation',()=>{
 const f={width:'8',height:'6',unit:'ft',movement:'sliding',sliding:'8',finish:'black',region:'telangana'};
 assert.deepEqual(config(f),{widthMm:2438,heightMm:1829,movement:'sliding',slidingWidthMm:null,coated:true,installationRegion:'telangana'});
 assert.equal(config({...f,width:'7.9'}),null);assert.equal(config({...f,width:'20.1'}),null);assert.ok(config({...f,width:'20'}));
 assert.equal(config({...f,movement:'combo'}),null);
 const c=config({...f,movement:'combo',sliding:'5.5',finish:'uncoated'});
 assert.equal(c.slidingWidthMm,1676);assert.equal(c.coated,false);
 assert.match(elevation(c,'horizontal-scroll','black'),/<circle/);
 assert.doesNotMatch(elevation({...c,movement:'swing'},'vertical-bands','black'),/<circle/);
 assert.notEqual(elevation(c,'geometric-panels','black'),elevation(c,'horizontal-scroll','black'));
});
test('two public canonical pages, two WebPs per page, all movements, no published unit rates',()=>{
 const slugs=['cnc-mixed-louver-iron-gate','cnc-louver-privacy-gate'];
 for(const s of slugs){
  const relative='/products/iron-gates/'+s, origin='https://woodenmax.in', html=read(relative.slice(1)+'.html');
  assert.ok(html.includes('rel="canonical" href="'+origin+relative+'"'));
  const ls=[...html.matchAll(/<img src="(\/images\/[^"]+\.webp)(?:\?v=[a-z0-9-]+)?"/g)].map(m=>m[1]);
  assert.equal(ls.length,s==='cnc-mixed-louver-iron-gate'?3:2);
  for(const asset of ls)assert.ok(read('sitemap-images.xml').includes(origin+asset));
  for(const m of ['value="sliding"','value="swing"','value="combo"','100 × 40 × 5 mm','GST extra. Lock not included.'])assert.ok(html.includes(m),m);
  assert.ok(read('sitemap.xml').includes(origin+relative));assert.ok(read('products/iron-gates.html').includes('href="'+relative+'"'));
  assert.doesNotMatch(html,/₹(?:220|320|35)\b/);
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(graph['@graph'][0].url,origin+relative);
 }
});

test('floral elevation retains lattice surround, paired bays and motion-specific hardware',()=>{
 const p={widthMm:3658,heightMm:1829,movement:'swing'};
 const view=elevation(p,'vertical-bands','black');
 assert.equal((view.match(/fill="url\(#floral-lattice\)"/g)||[]).length,4);
 assert.equal((view.match(/stroke="#e6ddc9"/g)||[]).length,2);
 assert.doesNotMatch(view,/<circle/);
 assert.match(elevation({...p,movement:'sliding'},'vertical-bands','black'),/<circle/);
 assert.match(view,/3658 × 1829 mm clear opening/);
});
test('saved gate carries dimensions, photos, per-job adjustments and totals without unit rates',()=>{
 const {quoteItem}=require('../js/mixed-gate-estimator.js');
 const p={widthMm:3658,heightMm:1829,movement:'swing',coated:true};
 const v={supplyTotal:67276.80,installationAmount:5000,gateWeightKg:288.04,gateAmount:63368.8,coatingAmount:908,
          hingesAmount:3000,wheelsAmount:0};
 const labels={key:'cnc-gate',title:'CNC gate',url:'/products/iron-gates/cnc-gate#gate-configurator',
               design:'Floral',movement:'Double swing',finish:'Matt black',region:'Hyderabad',hinge:'Lorry',wheel:'Tandem'};
 const photo='/images/products/iron-gates/cnc-floral-mixed-louver-steel-driveway-gate.webp';
 const item=quoteItem(p,v,labels,'drawing',photo);
 assert.equal(item.exactAmount,72276.8);assert.equal(item.qty,1);assert.equal(item.area,'3658 × 1829 mm');
 assert.equal(item.gateEstimate.photo,photo);assert.equal(item.gateEstimate.drawing,'drawing');
 assert.ok(item.details.some(x=>x.label==='Installation'&&x.value.includes('5,000')));
 assert.ok(item.details.some(x=>x.label==='Hinge preference'&&x.value==='Lorry'));
 assert.ok(!item.details.some(x=>/wheel|per kg|track/i.test(x.label)));
 assert.equal(quoteItem(p,v,labels,'drawing','https://attacker.invalid/cnc-photo.webp').gateEstimate.photo,'');
 assert.equal(quoteItem(p,{...v,supplyTotal:null},labels,'drawing',photo),null);
 assert.equal(quoteItem({...p,movement:'sliding'},v,labels,'drawing',photo),null);
});

test('all photo pattern IDs are explicit; legacy calculator stays separate',()=>{
 const {pricingPattern}=require('../js/mixed-gate-estimator.js');
 assert.equal(pricingPattern('vertical-bands'),'vertical-bands');
 assert.equal(pricingPattern('horizontal-scroll'),'horizontal-scroll');
 assert.equal(pricingPattern('privacy-board'),'privacy-board');
 assert.equal(pricingPattern('geometric-panels'),'geometric-panels');
 assert.equal(pricingPattern('open-vertical-louvers'),'open-vertical-louvers');
 assert.equal(pricingPattern('unknown'),null);
 assert.equal(pricingPattern('horizontal-scroll','legacy-sliding-reference'),'legacy-sliding-reference');
});

test('open vertical details do not inherit sheet or lattice and use the original reference',()=>{
 const {sectionRows,quoteItem}=require('../js/mixed-gate-estimator.js');
 assert.match(sectionRows('open-vertical-louvers').map(x=>x.join(' ')).join(' '),/75 × 75 × 2.*25 × 59 × 1\.6.*25 mm face \/ 63 mm clear gap/);
 assert.ok(!sectionRows('open-vertical-louvers').some(([l])=>/sheet|lattice/i.test(l)));
 assert.match(sectionRows('privacy-board').map(x=>x.join(' ')).join(' '),/75 × 38 × 2\.5.*25 × 75 × 1\.6.*2 mm MS sheet.*4 in spacing/);
 const ref='/images/products/iron-gates/double-swing-ms-gate-vertical-bars-geometric-infill.webp';
 const item=quoteItem({widthMm:2440,heightMm:1830,movement:'swing'},
   {supplyTotal:60000,gateAmount:57000,gateWeightKg:263.99,hingesAmount:3000,wheelsAmount:0,coatingAmount:0},
   {style:'open-vertical-louvers',design:'Open vertical louvers'},'drawing',ref);
 assert.equal(item.gateEstimate.photo,ref);
 assert.ok(item.details.some(x=>x.value.includes('63 mm clear gap')));
});

test('floral gives finished and billable weights separately, with no change to the charged amount',()=>{
 const {quoteItem,weightRows,sectionRows}=require('../js/mixed-gate-estimator.js');
 const v={supplyTotal:94794.90,gateWeightKg:359.98,estimatedActualGateWeightKg:251.99,cncWastagePercent:30,
          gateAmount:79195.60,coatingAmount:12599.30,hingesAmount:3000,wheelsAmount:0};
 assert.deepEqual(weightRows(v,'vertical-bands').map(x=>x[1]).slice(0,2),['251.99 kg','359.98 kg']);
 assert.deepEqual(weightRows(v,'horizontal-scroll'),[['Estimated gate weight','359.98 kg']]);
 assert.ok(sectionRows('vertical-bands').some(x=>x[1].includes('50 mm between layers')));
 assert.ok(!sectionRows('vertical-bands').some(x=>x[0]==='Top X lattice'));
 const quote=quoteItem({widthMm:2438,heightMm:1829,movement:'swing',coated:true},v,
    {style:'vertical-bands',design:'Floral'},'drawing','');
 assert.equal(quote.exactAmount,94794.90);
 assert.ok(quote.details.some(x=>x.label==='CNC cut-out wastage'&&x.value.startsWith('30%')));
});

test('a priced photo gate can format and export the added handle weight',()=>{
 const {quoteItem}=require('../js/mixed-gate-estimator.js');
 const p={widthMm:2438,heightMm:1829,movement:'swing',coated:true,handle:'standard'};
 const v={supplyTotal:98619.90,gateWeightKg:374.98,estimatedActualGateWeightKg:266.99,cncWastagePercent:30,
    handleHeightMm:914.4,handleWeightKg:15,handleWeightPerLeafKg:7.5,handleCentreFromBottomMm:1000,
    gateAmount:82495.60,coatingAmount:13124.30,hingesAmount:3000,wheelsAmount:0};
 const item=quoteItem(p,v,{style:'vertical-bands',design:'Floral'},'',null);
 assert.equal(item.exactAmount,98619.90);
 assert.ok(item.details.some(row=>row.label==='Handle weight included'&&row.value.includes('7.5 kg per leaf')));
 assert.ok(item.details.some(row=>row.label==='Handle centre from bottom'&&row.value==='1,000 mm'));
});

test('heavy photo gate permits wider sliding without exceeding five feet per swing leaf',()=>{
 const f={width:'30',height:'6',unit:'ft',movement:'sliding',sliding:'25',finish:'black',region:'none',hardwarePolicy:'20261216-heavy'};
 assert.ok(config(f).widthMm>6096);
 assert.ok(config({...f,movement:'combo',sliding:'25'}));
 assert.equal(config({...f,movement:'combo',sliding:'24'}),null);
 assert.equal(config({...f,movement:'swing'}),null);
 assert.ok(config({...f,movement:'swing',width:'10'}));
});
