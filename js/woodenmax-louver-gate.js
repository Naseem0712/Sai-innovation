/* The local drawing keeps controls responsive. Estimate amounts come only from WEOS. */
((env)=>{
'use strict';
const F=304.8, HEAVY='20261216-heavy';
const endpoint='https://weos.allukraft.com/api/public/woodenmax/louver-gate-estimate';
const palette={black:['Matt Black','#282a2d'],anthracite:['Anthracite Grey','#4b5057'],
 champagne:['Champagne','#9e8967'],white:['Traffic White','#edece7'],none:['Uncoated','#72777b']};
const gaps=[25,38,50,63], walls=[2.5,3,4], motions=['swing','sliding','combo','folding','folding-sliding'];
const foldOptions=['1:2','2:1','2:2','1:3','3:1','2:3','3:2','3:3'];
const topWheels={'1:1':1,'1:2':1,'1:3':2,'1:4':2,'2:2':2,'3:3':2};
const number=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
const fmt=x=>number.format(x);
function input(raw,colour) {
 const mm=x=>Math.round(Number(x)*(raw.unit==='mm'?1:F));
 const widthMm=mm(raw.width),heightMm=mm(raw.height);
 const {movement,orientation,pattern,installationRegion}=raw;
 const maxWidth=movement==='swing'?3048:['sliding','combo'].includes(movement)?20000:6500;
 if(!(widthMm>=900&&widthMm<=maxWidth&&heightMm>=900&&heightMm<=3200))return null;
 const clearGapMm=+raw.gap,outerWallMm=movement==='folding-sliding'?3:+raw.wall;
 if(!motions.includes(movement)||!['vertical','horizontal'].includes(orientation)||
 !['uniform','mixed'].includes(pattern)||!gaps.includes(clearGapMm)||!walls.includes(outerWallMm)||
 !['none','hyderabad','telangana','outside'].includes(installationRegion))return null;
 const handle=raw.handle||'standard';
 if(!['standard','full-height'].includes(handle))return null;
 const p={widthMm,heightMm,movement,orientation,pattern,clearGapMm,outerWallMm,coated:colour!=='none',installationRegion,handle,hardwarePolicy:HEAVY};
 if(movement==='combo'){
  const s=mm(raw.slidingWidth);if(!(s>=900&&widthMm-s>=750&&widthMm-s<=1524))return null;
  p.slidingWidthMm=s;
 }
 if(movement==='folding'||movement==='folding-sliding'){
  if(!(movement==='folding-sliding'?Object.hasOwn(topWheels,raw.fold):foldOptions.includes(raw.fold)))return null;
  const [left,right]=String(raw.fold).split(':').map(Number);
  p.foldingLeft=left;p.foldingRight=right;
 }
 return p;
}
function draftGeometry(p) {
 let leaves;
 if(p.movement==='combo')leaves=[['swing',p.widthMm-p.slidingWidthMm],['sliding',p.slidingWidthMm]];
 else if(['folding','folding-sliding'].includes(p.movement))leaves=Array.from({length:p.foldingLeft+p.foldingRight},()=>['folding',p.widthMm/(p.foldingLeft+p.foldingRight)]);
 else if(p.movement==='swing')leaves=Array.from({length:2},()=>['swing',p.widthMm/2]);
 else leaves=[['sliding',p.widthMm]];
 const types=p.pattern==='mixed'?[[25,38,1.6],[50,38,1.6],[100,38,1.6]]:[[25,50,1.5]];
 const horiz=p.orientation==='horizontal';
 let x=0;const outerFaceMm=p.movement==='folding-sliding'?50:75;
 return {outerFaceMm,outerWallMm:p.outerWallMm,orientation:p.orientation,clearGapMm:p.clearGapMm,leaves:leaves.map(([kind,widthMm])=>{
  const heightMm=p.heightMm,innerWidthMm=widthMm-2*outerFaceMm,innerHeightMm=heightMm-2*outerFaceMm;
  const span=horiz?innerHeightMm:innerWidthMm,lengthMm=horiz?innerWidthMm:innerHeightMm;
  let used=0,bars=[];
  for(let i=0;i<500;i++){
   const [faceMm,depthMm,wallMm]=types[i%types.length],offsetMm=used+(bars.length?p.clearGapMm:0);
   if(offsetMm+faceMm>span+1e-6)break;
   bars.push({offsetMm,faceMm,depthMm,wallMm,lengthMm});
   used=offsetMm+faceMm;
  }
  const edgeGapMm=Math.max(0,span-used)/2;
  bars=bars.map(b=>({...b,offsetMm:b.offsetMm+edgeGapMm}));
  const leaf={kind,xMm:x,widthMm,heightMm,innerWidthMm,innerHeightMm,edgeGapMm,bars};x+=widthMm;return leaf;
 })};
}
function elevation(p,g,colour,mobile=false,specified){
 const ink=palette[colour]?.[1]||palette.black[1], edge=colour==='white'?'#777a77':'#33373d';
 const overhead=p.movement==='folding-sliding';
 const track=g.leaves.some(l=>l.kind==='sliding'),k=Math.min((track?500:580)/p.widthMm,248/p.heightMm);
 const left=(720-p.widthMm*k-(track?95:0))/2, base=308, top=base-p.heightMm*k;
 const n=x=>Number(x.toFixed(2));
 const rect=(x,y,w,h,f,stroke=edge,sw=.65)=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(Math.max(0,w))+'" height="'+n(Math.max(0,h))+'" fill="'+f+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
 const line=(x,y,a,b,c,w)=>'<path d="M'+n(x)+' '+n(y)+'L'+n(a)+' '+n(b)+'" fill="none" stroke="'+c+'" stroke-width="'+w+'"/>';
 const label=(x,y,txt)=>'<text x="'+n(x)+'" y="'+n(y)+'" text-anchor="middle" fill="#394453" font-size="14" font-family="system-ui">'+txt+'</text>';
 const len=specified?.handleHeightMm??(p.handle==='full-height'?p.heightMm:Math.min(p.heightMm,3*F));
 const centre=specified?.handleCentreFromBottomMm??(p.handle==='full-height'?p.heightMm/2:Math.min(p.heightMm-len/2,Math.max(len/2,1000)));
 let shapes='',rollX=0;
 for(let i=0;i<g.leaves.length;i++){
  const l=g.leaves[i],x=left+l.xMm*k,w=l.widthMm*k,face=g.outerFaceMm*k,h=l.heightMm*k, y=base-h;
  shapes+=rect(x+.7,y,w-1.4,h,ink)+rect(x+face,y+face,l.innerWidthMm*k,l.innerHeightMm*k,'#f9f6ee');
  if(l.kind==='sliding')rollX=x;
  for(const b of l.bars){
   if(g.orientation==='horizontal')shapes+=rect(x+face,y+face+b.offsetMm*k,b.lengthMm*k,b.faceMm*k,ink,edge,.4);
   else shapes+=rect(x+face+b.offsetMm*k,y+face,b.faceMm*k,b.lengthMm*k,ink,edge,.4);
  }
  const handX=i===g.leaves.length-1&&g.leaves.length>1?x+face*.48:x+w-face*.48;
  shapes+=rect(handX-12.5*k,base-(centre+len/2)*k,25*k,len*k,'#55585a','#2b3033',.75);
  if(l.kind==='sliding'){
   for(const f of [.25,.75])shapes+='<circle cx="'+n(x+w*f)+'" cy="315" r="4.8" fill="#4d5258" stroke="#292d33"/>';
  }else{
   const hX=i===g.leaves.length-1?x+w-2:x+2;
   for(const f of [.21,.79])shapes+=rect(hX-2,y+h*f,4,9,'#a9abad');
   if(overhead)shapes+=rect(hX> x+w/2?hX-face*.55:hX+face*.27,base-face-457.2*k,Math.max(2,face*.23),457.2*k,'#abb0b5','#717876',.65);
  }
 }
 const x1=left+p.widthMm*k;
 let topRail='';
 if(overhead){
  topRail=rect(left,top-18,x1-left,7,'#a7a8a4','#565a62',1);
  const wheels=topWheels[p.foldingLeft+':'+p.foldingRight]||1;
  for(let i=0;i<wheels;i++){
   const x=left+(x1-left)*(i+1)/(wheels+1);
   topRail+=line(x,top-12,x,top,'#595e65',1.5)+'<circle cx="'+n(x)+'" cy="'+n(top-14)+'" r="3.6" fill="#626975" stroke="#2b2d32"/>';
  }
 }
 const rail=track?line(rollX,321,Math.min(672,x1+97),321,'#6e7780',2.6):'';
 const viewWidth=x1-left+(track?118:20),pad=Math.max(0,185-viewWidth)/2;
 const bounds=mobile?[left-10-pad,top-(overhead?24:9),viewWidth+2*pad,382-top+(overhead?24:9)]:[0,0,720,405];
 return '<svg xmlns="http://www.w3.org/2000/svg" width="'+n(bounds[2])+'" height="'+n(bounds[3])+'" viewBox="'+bounds.map(n).join(' ')+'"><rect width="720" height="405" rx="12" fill="#faf7ef"/>'+
  shapes+rail+topRail+line(48,324,672,324,'#d7c9b7',1)+line(left,350,x1,350,'#947752',1)+
  line(left,345,left,355,'#947752',1)+line(x1,345,x1,355,'#947752',1)+
  label((left+x1)/2,375,fmt(p.widthMm)+' × '+fmt(p.heightMm)+' mm')+'</svg>';
}
function accepts(v,p) {
 return Object.keys(p).every(k=>v[k]===p[k]) &&
  Array.isArray(v.geometry?.leaves) && v.geometry.leaves.length>=1&&v.geometry.leaves.length<=6 &&
  [v.gateWeightKg,v.gateAmount,v.coatingAmount,v.hingesAmount,v.handleHeightMm,v.handleWeightKg,v.handleWeightPerLeafKg].every(n=>Number.isFinite(n)&&n>=0) &&
  (Number.isFinite(v.wheelsAmount)&&v.wheelsAmount>=0||v.wheelsAmount===null&&v.extraWheelSetCount>0) &&
  (Number.isFinite(v.supplyTotal)||v.supplyTotal===null) &&
  (p.movement!=='folding-sliding'||(v.geometry.outerFaceMm===50&&
    v.wheelCount===topWheels[p.foldingLeft+':'+p.foldingRight]&&v.towerBoltCount===p.foldingLeft+p.foldingRight&&
    [v.topTrackAmount,v.towerBoltAmount,v.topTrackLengthMm,v.topTrackBillableLengthFt].every(n=>Number.isFinite(n)&&n>0)));
}
if(typeof module!=='undefined')module.exports={input,draftGeometry,elevation,accepts};
const d=env.document,root=d?.querySelector('[data-custom-louver]');if(!root)return;
const f=root.querySelector('form'), field=n=>f.elements.namedItem(n), val=n=>field(n).value, label=n=>field(n).selectedOptions[0]?.text||'';
const pic=root.querySelector('[data-ig-preview]'), info=root.querySelector('[data-ig-status]'), facts=root.querySelector('[data-ig-facts]');
const quote=root.querySelector('[data-ig-enquiry]'), colourLabel=root.querySelector('[data-ig-colour-label]');
let unit=val('unit'),colour='black',timer,controller,revision=0,previousWall=val('wall'),lastFoldMode='';
const row=([k,v])=>[Object.assign(d.createElement('dt'),{textContent:k}),Object.assign(d.createElement('dd'),{textContent:v})];
const selected=()=>input(Object.fromEntries(['width','height','unit','movement','orientation','pattern','wall','gap','fold','slidingWidth','installationRegion','handle'].map(n=>[n,val(n)])),colour);
function offer(p,v,g) {
 const count=g.leaves.reduce((a,l)=>a+l.bars.length,0);
 const profile=p.pattern==='uniform'?'25 × 50 × 1.5 mm':'25 / 50 / 100 mm faces · 38 mm deep · 1.6 mm wall';
 const face=g.outerFaceMm;
 const details=[
  ['Opening',fmt(p.widthMm)+' × '+fmt(p.heightMm)+' mm'],['Opening area',fmt(p.widthMm*p.heightMm/F**2)+' sq ft'],
  ['Finish',palette[colour][0]],['Outer frame',face+' × '+face+' × '+p.outerWallMm+' mm'],['Louvers',profile],
  ['Clear gap',p.clearGapMm+' mm'],['Infill pieces',fmt(count)],['Pull handles',label('handle')+' · 25 × 25 × 1.6 mm MS, both sides']
 ];
 if(v){
   details.push(['Estimated steel weight',fmt(v.gateWeightKg)+' kg'],
    ['Handle weight included',fmt(v.handleWeightPerLeafKg)+' kg per leaf · '+fmt(v.handleWeightKg)+' kg total'],
    ...(p.handle==='standard'&&Number.isFinite(v.handleCentreFromBottomMm)?[['Handle centre from bottom',fmt(v.handleCentreFromBottomMm)+' mm']]:[]),
    ['Gate fabrication',money.format(v.gateAmount)]);
   if(p.coated)details.push(['Powder coating',money.format(v.coatingAmount)]);
   if(v.hingesAmount>0)details.push(['SS hinges'+(Number.isInteger(v.hingeCount)&&v.hingeCount>0?' · '+v.hingeCount+' pcs':''),money.format(v.hingesAmount)]);
   if(p.movement==='folding-sliding'){
    details.push(['Top C-track',money.format(v.topTrackAmount)],
     ['Track length',fmt(v.topTrackLengthMm/F)+' ft installed · '+fmt(v.topTrackBillableLengthFt)+' ft billed (10 ft stock)'],
     ['Top track wheels · '+v.wheelCount+' pc',money.format(v.wheelsAmount)],
     ['18-inch aluminium tower bolts · '+v.towerBoltCount+' pc',money.format(v.towerBoltAmount)]);
   }
   if(p.movement==='sliding'||p.movement==='combo'){
    if(Number.isInteger(v.heavyWheelSetCount))details.push(['4×4 wheel sets · '+v.heavyWheelSetCount+' set(s)',money.format(v.heavyWheelsAmount)]);
    else if(Number.isFinite(v.wheelsAmount))details.push(['SS wheel sets',money.format(v.wheelsAmount)]);
    if(v.extraWheelSetCount>0)details.push(['2×2 wheel sets · '+v.extraWheelSetCount+' set(s)',Number.isFinite(v.extraWheelsAmount)?money.format(v.extraWheelsAmount):'Price to be confirmed']);
    details.push(['Track + SS304 rail',Number.isFinite(v.trackRailAmount)?money.format(v.trackRailAmount):'Pending confirmation']);
   }
   details.push(['Supply subtotal before GST',Number.isFinite(v.supplyTotal)?money.format(v.supplyTotal):'Pending']);
   details.push([p.movement==='folding-sliding'?'Installation · '+g.leaves.length+' leaves':'Installation (extra)',Number.isFinite(v.installationAmount)?money.format(v.installationAmount):'Supply only']);
   if(Number.isFinite(v.installationAmount)&&Number.isFinite(v.supplyTotal))
    details.push(['Supply + installation before GST',money.format((Math.round(v.supplyTotal*100)+Math.round(v.installationAmount*100))/100)]);
 }
 facts.replaceChildren(...details.flatMap(row));
 pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(elevation(p,g,colour,env.matchMedia?.('(max-width: 680px)').matches,v));
 quote.href='https://wa.me/917895328080?text='+encodeURIComponent('WoodenMax '+root.dataset.name+' | '+p.widthMm+' × '+p.heightMm+' mm | '+label('movement')+
  (p.movement==='combo'?' | Sliding leaf '+p.slidingWidthMm+' mm':['folding','folding-sliding'].includes(p.movement)?' | '+label('fold'):'')+
  ' | '+p.orientation+' | '+profile+' | '+p.clearGapMm+' mm clear gap | '+face+' × '+face+' × '+p.outerWallMm+' mm frame | '+label('handle')+' MS pull handles, both sides | '+palette[colour][0]+' | '+label('installationRegion'));
}
function syncFields(){
 const mode=val('movement'), track=mode==='combo',overhead=mode==='folding-sliding',fold=mode==='folding'||overhead;
 root.querySelector('[data-louver-fold]').hidden=!fold;field('fold').disabled=!fold;
 root.querySelector('[data-louver-split]').hidden=!track;field('slidingWidth').disabled=!track;
 const wall=field('wall');
 if(overhead&&!wall.disabled){previousWall=wall.value;wall.value='3';}
 else if(!overhead&&wall.disabled)wall.value=previousWall;
 wall.disabled=overhead;
 const wallTitle=root.querySelector('[data-louver-wall-title]');
 if(wallTitle)wallTitle.textContent=overhead?'50 × 50 × 3 mm outer frame':'75 × 75 mm outer frame wall';
 if(fold&&mode!==lastFoldMode){
  const previous=val('fold'), choices=overhead?Object.keys(topWheels):foldOptions;
  field('fold').replaceChildren(...choices.map(v=>Object.assign(d.createElement('option'),{value:v,textContent:v.replace(':',' + ')+' leaves'})));
  field('fold').value=choices.includes(previous)?previous:'2:2';lastFoldMode=mode;
 }
}
function render(){
 clearTimeout(timer);controller?.abort();const current=++revision;syncFields();
 const p=selected();
 if(!p){facts.replaceChildren();quote.removeAttribute('href');const mode=val('movement');info.textContent=
  mode==='swing'?'Each swing leaf may be up to 5 ft wide (10 ft overall for a double swing). Height 900–3,200 mm.':
  mode==='combo'?'Allow 750–1,524 mm for the swing leaf and at least 900 mm for the sliding leaf. Overall width up to 20,000 mm.':
  mode==='sliding'?'Enter sliding width 900–20,000 mm and height 900–3,200 mm.':'Enter folding width 900–6,500 mm and height 900–3,200 mm.';return;}
 const draft=draftGeometry(p);
 if(draft.leaves.some(l=>!l.bars.length)){facts.replaceChildren();quote.removeAttribute('href');info.textContent='At this size the selected leaves cannot fit the chosen infill. Use fewer leaves or a larger opening.';return;}
 offer(p,null,draft);info.textContent='Calculating the budget estimate…';
 timer=setTimeout(async()=>{
  const abort=new AbortController();controller=abort;const timeout=setTimeout(()=>abort.abort(),10000);
  try{
   const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',body:JSON.stringify(p),signal:abort.signal});
   if(!r.ok)throw Error('estimate');const v=await r.json();if(current!==revision)return;if(!accepts(v,p))throw Error('response');
   offer(p,v,v.geometry);
   const basisNote=v.sectionWeightBasis==='catalogue-and-nominal'?' Catalogue frame weights and estimated infill weights used.':v.sectionWeightBasis==='nominal'?' Steel weight is nominal; verify the supplier profile weights before fabrication.':'';
   info.textContent=(v.extraWheelSetCount>0&&v.extraWheelsAmount===null?'Total pending: the 2×2 wheel-set price must be confirmed. ':'')+
     'Budget estimate. GST, locks and customer-arranged civil work are extra.'+basisNote+
     (p.movement==='folding'?' Folding guides, stops and any special fittings are not included; confirm them in the measured quote.':
      p.movement==='folding-sliding'?' Top C-track, wheels and tower bolts are included. Final wheel positions and special guides or stops are confirmed on site.':
      ' Final fit and hardware are confirmed on site.');
  }catch(_){if(revision===current)info.textContent='Amounts are unavailable for this configuration. The design preview still works; request a measured quote.';}
  finally{clearTimeout(timeout);}
 },155);
}
function pickDefaults(){
 if(val('movement')!=='combo')return;
 const k=unit==='mm'?1:F,w=Number(val('width'))*k,s=Number(val('slidingWidth'))*k;
 if(w>=1650&&(!(s>=900)||w-s<750||w-s>1524)){
  const target=Math.min(w-750,Math.max(900,w-1500,w*.66));
  field('slidingWidth').value=unit==='mm'?Math.round(target):+(target/F).toFixed(3);
 }
}
f.addEventListener('submit',e=>{e.preventDefault();render();});
f.addEventListener('input',e=>{
 if(e.target===field('unit')){
  const next=val('unit');if(next!==unit)for(const nm of ['width','height','slidingWidth']){
   const x=Number(val(nm));if(x>0)field(nm).value=next==='mm'?Math.round(x*F):+(x/F).toFixed(3);
  }
  unit=next;
 }
 if(e.target===field('movement'))pickDefaults();
 if(e.target===field('width')||e.target===field('height'))root.querySelectorAll('[data-ig-preset]').forEach(b=>b.setAttribute('aria-pressed','false'));
 render();
});
root.querySelectorAll('[data-ig-colour]').forEach(btn=>btn.addEventListener('click',()=>{
 const key=btn.dataset.igColour;if(!palette[key])return;colour=key;
 root.querySelectorAll('[data-ig-colour]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
 colourLabel.textContent='Finish: '+palette[colour][0];render();
}));
root.querySelectorAll('[data-ig-preset]').forEach(btn=>btn.addEventListener('click',()=>{
 const [w,h]=btn.dataset.igPreset.split(':').map(Number);if(!(w>0&&h>0))return;
 for(const [name,x] of [['width',w],['height',h]])field(name).value=unit==='mm'?Math.round(x*F):x;
 root.querySelectorAll('[data-ig-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
 pickDefaults();render();
}));
pickDefaults();render();
})(typeof window==='undefined'?globalThis:window);
