'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'), read=p=>fs.readFileSync(path.join(root,p),'utf8');
const {drawing,dimensions}=require('../js/swing-gate-estimator.js');
test('two canonical pages, two catalogue references per page, matching discovery files and dimensions',()=>{
 for(const [slug,kind,w] of [['iron-entrance-door','single',4],['double-swing-iron-gate','double',8]]){
  const html=read('products/iron-gates/'+slug+'.html'), url='https://woodenmax.in/products/iron-gates/'+slug;
  assert.ok(html.includes('rel="canonical" href="'+url+'"'));assert.ok(html.includes('name="width" type="number" value="'+w+'"'));
  const images=[...html.matchAll(/<img src="(\/images\/[^"]+\.webp)(?:\?v=[a-z0-9-]+)?"/g)].map(a=>a[1]);
  assert.equal(images.length,2);assert.ok(images.every(i=>i.includes('/'+kind+'-swing-ms')));
  for(const i of images)assert.ok(read('sitemap-images.xml').includes('https://woodenmax.in'+i));
  assert.ok(read('sitemap.xml').includes('<loc>'+url+'</loc>'));
  assert.ok(read('products/iron-gates.html').includes('href="/products/iron-gates/'+slug));
  assert.match(html,/GST extra/);assert.match(html,/concrete and civil work/);
 }
});
test('different pattern geometries, default dimensions and allowed bounds',()=>{
 const single=dimensions(4,6,'ft'),wide=dimensions(8,6,'ft');
 assert.deepEqual(single,{widthMm:1219,heightMm:1829});
 assert.deepEqual(wide,{widthMm:2438,heightMm:1829});
 assert.equal(dimensions(8,2,'ft'),null);
 const a=drawing(1219,1829,'single-floral','black'),b=drawing(2438,1829,'double-floral','black'),c=drawing(2438,1829,'double-geometric','white');
 assert.match(a,/fill="url\(#mesh\)"/);
 assert.equal((b.match(/M48 225/g)||[]).length,2);
 assert.doesNotMatch(c,/M48 225/);assert.match(c,/#ece9df/);
});
test('renders weight and amount breakdown based on returned quote only',async()=>{
 const fields={unit:{value:'ft'},width:{value:'8'},height:{value:'6'},pattern:{value:'double-floral',selectedOptions:[{text:'Floral'}]},finish:{value:'black',selectedOptions:[{text:'Black'}]},region:{value:'hyderabad',selectedOptions:[{text:'Hyderabad'}]}};
 const listeners={};let next,body;
 const pics={},status={},quote={},terms={replaceChildren(...nodes){this.nodes=nodes.map(v=>v.textContent)}};
 const form={elements:{namedItem:k=>fields[k]},addEventListener:(n,f)=>listeners[n]=f};
 const nodes={'form':form,'[data-swing-drawing]':pics,'[data-swing-output]':terms,'[data-swing-status]':status,'[data-swing-quote]':quote};
 const doc={querySelector:()=>({querySelector:k=>nodes[k]}),querySelectorAll:()=>[],createElement:()=>({})};
 const win={document:doc};
 vm.runInNewContext(read('js/swing-gate-estimator.js'),{window:win,Intl,AbortController,clearTimeout(){},setTimeout(cb,ms){if(ms===180)next=cb},async fetch(url,opts){body=JSON.parse(opts.body);assert.match(url,/swing-estimate$/);return{ok:true,json:async()=>({...body,weightKg:120,handleHeightMm:914.4,handleWeightPerLeafKg:7.5,handleWeightKg:15,fabricationAmount:21600,coatingAmount:4200,hingesAmount:3000,hingeCount:8,supplyTotal:28800,installationAmount:2500})}}});
 await next();
 assert.deepEqual(body,{widthMm:2438,heightMm:1829,pattern:'double-floral',coated:true,installationRegion:'hyderabad',handle:'standard',hardwarePolicy:'20261216-heavy'});
 assert.ok(terms.nodes.includes('120 kg'));assert.ok(terms.nodes.includes('₹28,800.00'));assert.ok(terms.nodes.includes('₹31,300.00'));assert.match(pics.src,/^data:image\/svg/);
 fields.finish.value='none';
 listeners.input({target:fields.finish});await next();assert.equal(body.coated,false);assert.ok(terms.nodes.includes('Not selected'));
});
