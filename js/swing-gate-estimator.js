/* Photo-referenced swing elevations. Pricing is returned by the public estimator. */
((env)=>{
'use strict';
const endpoint='https://weos.allukraft.com/api/public/woodenmax/swing-estimate';
const finishes={black:'#292d32',grey:'#646b72',white:'#ece9df',champagne:'#9e8967',none:'#737e86'};
const patterns=new Set(['single-floral','single-floral-detail','double-floral','double-geometric']);
const ft=304.8, HEAVY='20261216-heavy';
const photoPath=/^\/images\/products\/iron-gates\/(?:single|double)-swing-ms-[a-z0-9-]+\.webp$/;
const fmt=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
const money=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
function drawing(w,h,p,f,handleType='standard',mobile=false,motionEnabled=false){
 const double=p.startsWith('double-'), geometric=p==='double-geometric';
 const c=finishes[f]||finishes.black;
 const scale=Math.min(630/w,330/h), a=w*scale,b=h*scale,x=(720-a)/2,y=(430-b)/2;
 const n=v=>+v.toFixed(2);
 const rect=(x,y,w,h,fill=c,s='#353a40')=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+fill+'" stroke="'+s+'" stroke-width="1"/>';
 const path=(d,s=c,v=2,fill='none')=>'<path d="'+d+'" fill="'+fill+'" stroke="'+s+'" stroke-width="'+v+'" stroke-linecap="round" stroke-linejoin="round"/>';
 const bar=(x,y,a,b,v,s)=>path('M '+n(x)+' '+n(y)+' L '+n(a)+' '+n(b),s,v);
 const motif=color=>'<svg viewBox="0 0 100 240" x="0" y="0" width="100" height="240"><g fill="none" stroke="'+color+'" stroke-linecap="round" stroke-width="2.7"><path d="M48 225 Q88 169 51 122 T64 26 M50 216 Q12 171 44 143 T27 58 M53 200 Q78 187 83 147 M52 171 Q74 136 58 111 M48 140 Q28 128 18 104 M48 119 Q72 87 78 60 M42 150 Q19 156 13 183 M48 94 Q56 63 43 41"/><path d="M65 48 Q85 26 74 15 Q61 20 65 48 M27 80 Q8 66 15 49 Q30 55 27 80 M69 94 Q92 84 88 72 Q72 75 69 94 M35 126 Q13 124 11 112 Q23 108 35 126 M64 155 Q90 143 91 126 Q73 129 64 155 M32 176 Q10 176 9 195 Q23 192 32 176 M63 206 Q86 199 90 180 Q72 185 63 206"/></g><g fill="'+color+'"><circle cx="35" cy="38" r="2.8"/><circle cx="79" cy="109" r="2.5"/><circle cx="25" cy="147" r="2.5"/><circle cx="71" cy="217" r="2.4"/></g></svg>';
 const floral=(left,top,width,height)=>rect(left,top,width,height,c)+ '<g transform="translate('+n(left+width*.10)+' '+n(top+height*.055)+') scale('+n(width*.80/100)+' '+n(height*.89/240)+')">'+motif('#f5f1e9')+'</g>';
 const handleLen=handleType==='full-height'?h:Math.min(h,3*ft);
 const handleCentre=handleType==='full-height'?h/2:Math.min(h-handleLen/2,Math.max(handleLen/2,1000));
 const pivots=[]; let shapes='', count=double?2:1, gap=double?5:0;
 const leaf=(a-gap)/count;
 for(let i=0;i<count;i++){
  const l=x+i*(leaf+gap), f=geometric?75*scale:Math.max(4, Math.min(12,leaf*.07)), q=l+f, top=y+f, iw=leaf-2*f, ih=b-2*f;
  pivots.push(['g'+i,l,l+leaf,y,y+b,i?'R':'L'].join(' '));
  const depth=(geometric?75:38)*scale, recessed=motionEnabled&&iw>0&&ih>0;
  shapes+='<g data-motion-part="g'+i+'"'+(recessed?' data-motion-aperture="' + [q,top,q+iw,top+ih].map(n).join(' ') + '" data-motion-depth="'+n(depth)+'" data-motion-bounds="'+n(y)+' '+n(y+b)+'" data-motion-frame="'+c+'"':'')+'>';
  shapes+=rect(l,y,leaf,b)+(recessed?'<g data-motion-infill="1">':'')+rect(q,top,iw,ih,'#efece4');
  if(geometric) {
   const face=25*scale,pitch=88*scale,bars=Math.max(0,1+Math.floor((iw-face)/pitch));
   const pad=Math.max(0,iw-face-(bars-1)*pitch)/2;
   for(let j=0;j<bars;j++)shapes+=rect(q+pad+j*pitch,top,face,ih);
  } else {
   const panel=iw*(double?.23:.37);
   const floralX=double&&i===1?q+iw-panel:q;
   const barX=double&&i===1?q:q+panel;
   const sw=iw-panel;
   shapes+=floral(floralX,top,panel,ih);
   const margin=double?0:ih*.16;
   if(!double){
    shapes+=rect(barX,top,sw,margin,'url(#mesh)')+rect(barX,top+ih-margin,sw,margin,'url(#mesh)');
   }
   const k=double?17:9, bh=(ih-2*margin)/k;
   for(let j=0;j<k;j++) shapes+=rect(barX,top+margin+j*bh+bh*.09,sw,bh*.82,c);
   shapes+=bar(double&&i===1?floralX:barX,top,double&&i===1?floralX:barX,top+ih,Math.max(2,f*.6));
  }
  if(recessed)shapes+='</g>';
  const hingeX=i===1?l+leaf-2:l+2;
  for(const t of [.20,.78]) shapes+=rect(hingeX-4,y+b*t-6,8,12,'#999da1');
  const handle=i===1?l+f*.65:l+leaf-f*.65;
  shapes+=rect(handle-12.5*scale,y+b-(handleCentre+handleLen/2)*scale,25*scale,handleLen*scale,'#666f73','#33383b');
  shapes+='</g>';
 }
 if(geometric){
  const cx=x+a/2,cy=y+b*.53,m=Math.min(a,b)*.15;
  const diamond=k=>'M '+n(cx)+' '+n(cy-k)+' L '+n(cx+k)+' '+n(cy)+' L '+n(cx)+' '+n(cy+k)+' L '+n(cx-k)+' '+n(cy)+' Z';
  let accents=path(diamond(m),'#989a94',4,'#eeeae0')+path(diamond(m*.65),c,3);
  for(const side of [-1,1])for(const dy of [-1,1]){
   const t=m*.53;accents+=rect(cx+side*m*1.26-t/2,cy+dy*m*.70-t/2,t,t,'#eeeae0',c);
  }
  for(let i=0;i<2;i++){
   const clip='gate-accent-'+i;
   shapes+='<defs><clipPath id="'+clip+'"><rect x="'+(i?cx:x)+'" y="'+y+'" width="'+a/2+'" height="'+b+'"/></clipPath></defs>'+
    '<g data-motion-part="g'+i+'"><g clip-path="url(#'+clip+')">'+accents+'</g></g>';
  }
 }

 const jamb=(at,side,head,foot)=>{
  const pw=12,px=at+(side<0?-pw:0);
  const r=(xx,yy,w,h,fill)=>'<rect x="'+n(xx)+'" y="'+n(yy)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+fill+'"/>';
  let marks='';
  for(let yy=head+12;yy<foot;yy+=12)marks+=r(px,yy,pw,.5,'#a8a69f');
  return '<g data-wm-jamb="'+(side<0?'left':'right')+'" pointer-events="none">'+r(px,head,pw,foot-head,'#d2cfca')+r(px+(side<0?pw-2:0),head,2,foot-head,'#aaa8a0')+marks+'</g>';
 };
 const dY=y+b+20, dX=x-(motionEnabled?17:11);
 const pad=Math.max(0,185-a-34)/2;
 const box=mobile?[x-(motionEnabled?28:22)-pad,y-8,a+(motionEnabled?52:34)+2*pad,dY-y+43]:[0,0,720,450];
 if(motionEnabled){const old=box[1];box[1]=Math.min(old,y-.18*leaf-9);box[3]+=old-box[1]+20;}
 const motion=motionEnabled?' data-pivot-scale="'+scale+' '+scale+'" data-pivot-plan-y="'+(dY+41)+'" data-pivot-layout="'+pivots.join('|')+'"':'';
 return '<svg'+motion+' xmlns="http://www.w3.org/2000/svg" width="'+n(box[2])+'" height="'+n(box[3])+'" viewBox="'+box.map(n).join(' ')+'"><defs><pattern id="mesh" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M0 6.5L6.5 0 13 6.5 6.5 13Z" fill="#ebe8df" stroke="'+c+'" stroke-width="1.5"/></pattern></defs><rect width="720" height="450" rx="12" fill="#f8f6ef"/>'+shapes+ (motionEnabled?jamb(x,-1,y-4,y+b+2)+jamb(x+a,1,y-4,y+b+2):'')+bar(x,dY,x+a,dY,1,'#74573b')+bar(x,dY-4,x,dY+4,1,'#74573b')+bar(x+a,dY-4,x+a,dY+4,1,'#74573b')+bar(dX,y,dX,y+b,1,'#74573b')+'<g font-family="system-ui" font-size="14" fill="#43382e" text-anchor="middle"><text x="360" y="'+n(dY+20)+'">'+fmt.format(w)+' × '+fmt.format(h)+' mm</text></g></svg>';
}
function sectionRows(pattern){
 return pattern==='double-geometric'?[['Outer frame','75 × 75 × 2 mm MS hollow section'],['Vertical louvers','25 × 59 × 1.6 mm MS hollow sections'],['Louver face / clear gap','25 mm face / 63 mm clear gap']]:[['Outer frame','75 × 38 × 2.5 mm MS hollow section'],['Inner profiles','25 × 75 × 1.6 mm MS hollow sections, without gaps'],['Sheet','2 mm MS sheet'],['Top X lattice','10 × 10 mm regular MS solid bars, crossed at 4 in spacing']];
}
const cents=x=>Number.isFinite(x)&&x>=0?Math.round(x*100):null;
function matchingResult(p,v){
 return v&&v.widthMm===p.widthMm&&v.heightMm===p.heightMm&&v.pattern===p.pattern&&
  v.installationRegion===p.installationRegion&&v.handle===p.handle&&v.hardwarePolicy===HEAVY;
}
function checkedTotal(p,v){
 if(!matchingResult(p,v))return null;
 const count=p.pattern.startsWith('double-')?2:1;
 if(v.leafCount!==count||v.hingeCount!==4*count||
   ![v.weightKg,v.handleHeightMm,v.handleWeightKg,v.handleWeightPerLeafKg,v.fabricationAmount,v.coatingAmount,v.hingesAmount,v.supplyTotal].every(x=>Number.isFinite(x)&&x>=0)||
   (p.handle==='standard'&&!Number.isFinite(v.handleCentreFromBottomMm))||
   v.currency!=='INR'||v.gstExtra!==true||v.concreteByCustomer!==true||
   (p.coated===false&&v.coatingAmount!==0))return null;
 const supply=cents(v.supplyTotal);
 if(supply<=0||supply!==cents(v.fabricationAmount)+cents(v.coatingAmount)+cents(v.hingesAmount))return null;
 const requiresInstall=p.installationRegion==='hyderabad'||p.installationRegion==='telangana';
 const install=requiresInstall?cents(v.installationAmount):0;
 if(requiresInstall?(install===null||install===0):v.installationAmount!==null)return null;
 return (supply+install)/100;
}
function quoteItem(p,v,labels,svg,photo) {
 const exactAmount=checkedTotal(p,v),pricePending=exactAmount===null,known=matchingResult(p,v)?v:{};
 if(!/^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(svg)||svg.length>=100000)return null;
 const size=p.widthMm+' × '+p.heightMm+' mm';
 const kg=n=>fmt.format(n)+' kg';
 const rows=[
  ['Design',labels.design],['Opening type',p.pattern.startsWith('double-')?'Double swing · two leaves':'Single swing · one leaf'],
  ['Clear opening',size],['Area',(p.widthMm*p.heightMm/(ft*ft)).toFixed(2)+' sq ft'],...sectionRows(p.pattern),
  ['Tube brand','APL Apollo or Tata hollow sections, subject to availability'],
  ['Mill markings','Brand stamps may remain after coating, but cut lengths may not show the mark.'],
  ['Finish',labels.finish],
  ...(Number.isFinite(known.weightKg)&&known.weightKg>0?[['Estimated steel weight',kg(known.weightKg)]]:[]),
  ['MS pull handles',(p.handle==='full-height'?'Full door height':'Standard')+' · '+(Number.isFinite(known.handleHeightMm)?fmt.format(known.handleHeightMm)+' mm · ':'')+'25 × 25 × 1.6 mm, both sides'],
  ...([known.handleWeightPerLeafKg,known.handleWeightKg].every(x=>Number.isFinite(x)&&x>=0)?[['Handle weight included',kg(known.handleWeightPerLeafKg)+' per leaf · '+kg(known.handleWeightKg)+' total']]:[]),
  ...(p.handle==='standard'&&Number.isFinite(known.handleCentreFromBottomMm)?[['Handle centre from bottom',fmt.format(known.handleCentreFromBottomMm)+' mm']]:[]),
  ['Hinge preference',labels.hinge],['Wall / post fixing',labels.fixing],
  ...(pricePending?[
    ['SS hinges',(p.pattern.startsWith('double-')?8:4)+' pcs'],
    ['Installation',p.installationRegion==='hyderabad'||p.installationRegion==='telangana'?labels.region+' · price pending':'Not included (supply only)']
   ]:[
    ['Gate fabrication',money.format(v.fabricationAmount)],
    ...(p.coated?[['Powder coating',money.format(v.coatingAmount)]]:[]),
    ['SS hinges · '+v.hingeCount+' pcs',money.format(v.hingesAmount)],
    ['Supply subtotal',money.format(v.supplyTotal)],
    ['Installation',Number.isFinite(v.installationAmount)?labels.region+' · '+money.format(v.installationAmount):'Not included (supply only)']
   ]),
  ['Exclusions','Lock, concrete and civil works excluded. GST extra. Final dimensions and installation conditions to be verified.']
 ].filter(row=>row[1]);
 return {productKey:labels.key,productName:labels.title,category:'Iron Gates',pageUrl:labels.url,
  area:size,qty:1,amount:pricePending?'Price pending':money.format(exactAmount),exactAmount:exactAmount??0,pricePending,details:rows.map(([label,value])=>({label,value})),
  gateEstimate:{drawing:svg,photo:photoPath.test(photo||'')?photo:'',widthMm:p.widthMm,heightMm:p.heightMm,selection:labels.selection,pricePending}};
}
function dimensions(w,h,u){const k=u==='ft'?ft:1,w0=Math.round(w*k),h0=Math.round(h*k);return w0>=900&&w0<=6500&&h0>=900&&h0<=3200?{widthMm:w0,heightMm:h0}:null;}
if(typeof module!=='undefined')module.exports={drawing,dimensions,quoteItem,checkedTotal,sectionRows};
const doc=env.document, root=doc?.querySelector('[data-swing-estimate]');
if(!root)return;
const form=root.querySelector('form'), E=n=>form.elements.namedItem(n), pic=root.querySelector('[data-swing-drawing]'), terms=root.querySelector('[data-swing-output]'), status=root.querySelector('[data-swing-status]'), quote=root.querySelector('[data-swing-quote]');
const add=root.querySelector('[data-add-gate-quote]'),view=root.querySelector('[data-view-gate-quote]'),quoteStatus=root.querySelector('[data-gate-quote-status]');
const gateEvents=env.createIronCalculatorTracking?.(root);
const canonicalPath=env.location.pathname.replace(/\.html$/,'').replace(/\/$/,'');
const fields=['unit','width','height','pattern','finish','region','handle'];
const preferences=[['[data-hinge-choice]','hinge'],['[data-fixing-choice]','fixing']];
let rev=0,timer,abort,unit=E('unit').value,priced=null,editing=null,savedPhoto='';
const currentSelection=()=>Object.fromEntries(fields.map(key=>[key,E(key).value]));
const label=key=>E(key).selectedOptions[0]?.text||'';
function restore(){
 const store=env.WoodenMaxQuoteStore,id=store?.getEditing(),item=id&&store.get(id);
 if(!add||!item?.gateEstimate?.selection||typeof item.pageUrl!=='string'||!item.pageUrl.startsWith(canonicalPath+'#'))return false;
 const data=item.gateEstimate.selection;
 for(const key of fields){
   const el=E(key), val=data[key]??(key==='handle'?'standard':'');
   if(typeof val!=='string'||(el.options&&![...el.options].some(o=>o.value===val)))return false;
 }
 editing=id;
 savedPhoto=photoPath.test(item.gateEstimate.photo||'')&&[...doc.querySelectorAll('[data-swing-pattern]')].some(b=>b.dataset.swingPattern===data.pattern&&photoFor(b)===item.gateEstimate.photo)?item.gateEstimate.photo:'';
 for(const key of fields)E(key).value=data[key]??(key==='handle'?'standard':'');
 unit=E('unit').value;
 for(const [selector,key] of preferences){
   const el=root.querySelector(selector);
   if(el&&[...el.options].some(o=>o.value===data[key])){el.value=data[key];el.dispatchEvent(new Event('input',{bubbles:true}));}
 }
 add.textContent='Update Quote Item';
 configure();
 return true;
}
const photoFor=b=>b?.closest('figure')?.querySelector('img')?.getAttribute('src')?.split('?')[0]||'';
if(add&&view&&quoteStatus){
 view.addEventListener('click',()=>{
  if(env.WoodenMaxQuote?.openCart)env.WoodenMaxQuote.openCart();
  else quoteStatus.textContent='Quote viewer is unavailable. Reload and try again.';
 });
 doc.addEventListener('wm-edit-gate-estimate',()=>{if(restore())root.scrollIntoView({block:'start'});});
 doc.addEventListener('DOMContentLoaded',restore,{once:true});
 add.addEventListener('click',()=>{
  if(!priced)return;
  const store=env.WoodenMaxQuoteStore;
  if(!store){quoteStatus.textContent='Quote is unavailable. Reload and try again.';return;}
  const {p,v,f,selection}=priced;
  if(fields.some(key=>E(key).value!==selection[key])){configure();return;}
  const chosen=[...doc.querySelectorAll('[data-swing-pattern]')].filter(b=>b.dataset.swingPattern===p.pattern);
  const photo=chosen.some(b=>photoFor(b)===savedPhoto)?savedPhoto:photoFor(chosen[0]);
  const labels={title:doc.querySelector('main h1')?.textContent.trim()||'Iron Swing Gate',key:canonicalPath.split('/').pop(),
   url:canonicalPath+'#gate-configurator',design:label('pattern'),finish:label('finish'),region:label('region'),selection:{...selection}};
  for(const [selector,key] of preferences){
   const el=root.querySelector(selector);
   labels[key]=el?.selectedOptions[0]?.text||'';
   labels.selection[key]=el?.value||'';
  }
  try {
   const svg='data:image/svg+xml;base64,'+env.btoa(unescape(encodeURIComponent(drawing(p.widthMm,p.heightMm,p.pattern,f,p.handle))));
   const item=quoteItem(p,v,labels,svg,photo);
   if(!item)throw Error('Incomplete estimate');
   const updated=editing&&store.get(editing);
   let stored;
   if(updated){stored=store.update(editing,item);store.clearEditing();editing=null;add.textContent='Add to Quote';}
   else stored=store.add(item);
   gateEvents?.saved(stored,Boolean(updated),undefined);
   quoteStatus.textContent=item.pricePending?'Gate design saved. Price pending.':updated?'Quote item updated.':'Gate added. Open View Quote & PDF to download.';
   priced=null;add.disabled=true;
  }catch(_){quoteStatus.textContent='Could not save this gate. Your configuration is unchanged.';}
 });
}
function setRows(rows){terms.replaceChildren(...rows.flatMap(([l,v])=>[Object.assign(doc.createElement('dt'),{textContent:l}),Object.assign(doc.createElement('dd'),{textContent:v})]));}
const gateEnquiry=env.WoodenMaxIronEnquiry?.mount(quote);
function configure(){
 gateEnquiry?.();
 clearTimeout(timer);abort?.abort();const version=++rev;
 const d=dimensions(+E('width').value,+E('height').value,unit), pattern=E('pattern').value, f=E('finish').value, region=E('region').value, handle=E('handle')?.value||'standard';
 setRows([]);priced=null;
 if(add){add.disabled=true;quoteStatus.textContent=editing?'Editing saved gate. Update to save these changes.':'';}
 const cap=pattern.startsWith('double-')?3048:1524;
 if(!d||d.widthMm>cap||!patterns.has(pattern)){env.WoodenMaxOpening?.mount(pic,null);status.textContent='Each swing leaf may be up to 5 ft wide. '+(cap===3048?'Double swing opens up to 10 ft overall.':'Choose a double swing gate for a wider opening.')+' Height 900–3,200 mm.';quote.removeAttribute('href');return;}
 gateEnquiry?.({w:d.widthMm,h:d.heightMm,design:pattern,layout:'swing',finish:f});
 const svg=drawing(d.widthMm,d.heightMm,pattern,f,handle,env.matchMedia?.('(max-width: 680px)').matches,true);
 pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 env.WoodenMaxOpening?.mount(pic,svg);
 quote.href='https://wa.me/917895328080?text='+encodeURIComponent('WoodenMax '+E('pattern').selectedOptions[0].text+' | '+d.widthMm+' × '+d.heightMm+' mm | '+E('finish').selectedOptions[0].text+' | '+E('region').selectedOptions[0].text+' | '+(handle==='full-height'?'Full-height':'3 ft')+' MS pull handles, both sides');
 const p={...d,pattern,coated:f!=='none',installationRegion:region,handle,hardwarePolicy:HEAVY},selection=currentSelection();
 const sectionsOut=root.querySelector('[data-swing-materials]');
 if(sectionsOut)sectionsOut.replaceChildren(...sectionRows(pattern).flatMap(([label,value])=>[
   Object.assign(doc.createElement('dt'),{textContent:label}),Object.assign(doc.createElement('dd'),{textContent:value})
 ]));
 if(add){priced={p,v:null,f,selection};add.disabled=false;}
 status.textContent='Calculating estimated weight and amounts… You can save the design while pricing is pending.';
 timer=setTimeout(async()=>{
  abort=new AbortController();const req=abort;const timeout=setTimeout(()=>req.abort(),9000);
  try{
   const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',signal:req.signal,body:JSON.stringify(p)});
   if(!r.ok)throw Error();const v=await r.json();
   if(version!==rev)return;
   if(priced&&matchingResult(p,v))priced={p,v,f,selection};
   const total=checkedTotal(p,v);if(total===null)throw Error();
   setRows([['Estimated steel weight',fmt.format(v.weightKg)+' kg'],['MS pull handles',(handle==='full-height'?'Full door height':'Standard')+' · '+fmt.format(v.handleHeightMm)+' mm · 25 × 25 × 1.6 mm, both sides'],['Handle weight included',fmt.format(v.handleWeightPerLeafKg)+' kg per leaf · '+fmt.format(v.handleWeightKg)+' kg total'],...(handle==='standard'&&Number.isFinite(v.handleCentreFromBottomMm)?[['Handle centre from bottom',fmt.format(v.handleCentreFromBottomMm)+' mm']]:[]),['Gate fabrication',money.format(v.fabricationAmount)],
     ['Powder coating',f==='none'?'Not selected':money.format(v.coatingAmount)],['SS hinges'+(Number.isInteger(v.hingeCount)?' · '+v.hingeCount+' pcs':''),money.format(v.hingesAmount)],
     ['Supply-only total (before GST)',money.format(v.supplyTotal)],['Installation (extra)',Number.isFinite(v.installationAmount)?money.format(v.installationAmount):region==='outside'?'Not available':'Not selected'],
     ...(Number.isFinite(v.installationAmount)?[['Supply + installation (before GST)',money.format(total)]]:[])]);
   gateEvents?.result([p,f],total,false);
   status.textContent=v.weightPartial===true?'Estimated steel weight excludes hardware, posts and concrete. Final weight and amount need a measured quote.':'Budget estimate only. Final weight and amount depend on the confirmed sections, pattern and site.';
  }catch(_){if(version===rev)status.textContent='Price pending. Save the design to your estimate or request a measured quote.';}
  finally{clearTimeout(timeout);}
 },180);
}
form.addEventListener('submit',e=>{e.preventDefault();configure();});
form.addEventListener('input',e=>{
 if(e.target===E('unit')){
  const next=E('unit').value;
  if(next!==unit)for(const key of ['width','height']){
   const v=+E(key).value;if(v>0)E(key).value=next==='ft'?String(+(v/ft).toFixed(3)):String(Math.round(v*ft));
  }
  unit=next;
 }
 configure();
});
doc.querySelectorAll('[data-swing-pattern]').forEach(b=>b.addEventListener('click',()=>{
 const id=b.dataset.swingPattern;if(![...E('pattern').options].some(o=>o.value===id))return;
 E('pattern').value=id;savedPhoto=photoFor(b);configure();pic.scrollIntoView({behavior:env.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
}));
configure();
})(typeof window==='undefined'?globalThis:window);
