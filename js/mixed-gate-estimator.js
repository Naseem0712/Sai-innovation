/* Public quote amounts come from the server; no unit rates in this file. */
((env)=>{
'use strict';
const F=304.8, HEAVY='20261216-heavy', endpoint='https://weos.allukraft.com/api/public/woodenmax/cnc-louver-estimate';
const ink={black:'#343638',grey:'#606970',champagne:'#9e8967',white:'#dfded8',uncoated:'#74797c'};
const material='MS hollow-pipe frame and louvers with CNC-cut steel sheet';
const photoPath=/^\/images\/products\/iron-gates\/(?:cnc-[a-z0-9-]+|double-swing-ms-gate-vertical-bars-geometric-infill)\.webp$/;
function sectionRows(style){
 if(style==='open-vertical-louvers')return [['Outer frame','75 × 75 × 2 mm MS hollow section'],['Vertical louvers','25 × 59 × 1.6 mm MS hollow sections'],['Louver face / clear gap','25 mm face / 63 mm clear gap']];
 return [['Outer frame','75 × 38 × 2.5 mm MS hollow section'],
  ['Inner profiles','25 × 75 × 1.6 mm MS hollow sections, without gaps'],
  ['Sheet','2 mm MS sheet'],
  style==='vertical-bands'
   ?['Outer CNC jaali','Double-layer, front and back. Two 2 mm CNC-cut MS sheets with 50 mm between layers.']
   :['Top X lattice','10 × 10 mm solid MS bars, crossed at 4 in spacing']];
}
function weightRows(v,style){
 if(!Number.isFinite(v.gateWeightKg)||v.gateWeightKg<0)return [];
 const kg=n=>n.toFixed(2)+' kg';
 if(style==='vertical-bands'&&Number.isFinite(v.estimatedActualGateWeightKg)&&v.estimatedActualGateWeightKg>=0&&v.estimatedActualGateWeightKg<=v.gateWeightKg&&v.cncWastagePercent===30){
  return [['Estimated finished gate weight',kg(v.estimatedActualGateWeightKg)],
   ['Billable steel weight',kg(v.gateWeightKg)],
   ['CNC cut-out wastage','30% of base gate steel, before handles. Charges include this allowance.']];
 }
 return [['Estimated gate weight',kg(v.gateWeightKg)]];
}
function handleRows(v,mode){
 if(!mode||!Number.isFinite(v.handleHeightMm)||!Number.isFinite(v.handleWeightKg))return [];
 const fmt=new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format;
 return [['MS pull handles', (mode==='full-height'?'Full door height':'Standard')+' · '+fmt(v.handleHeightMm)+' mm long · 25 × 25 × 1.6 mm, both sides'],
 ...(Number.isFinite(v.handleWeightPerLeafKg)?[['Handle weight included',fmt(v.handleWeightPerLeafKg)+' kg per leaf · '+fmt(v.handleWeightKg)+' kg total']]:[]),
 ...(mode==='standard'&&Number.isFinite(v.handleCentreFromBottomMm)?[['Handle centre from bottom',fmt(v.handleCentreFromBottomMm)+' mm']]:[])];
}
function wheelsRows(v,movement,format){
 if(movement==='swing')return [];
 if(!Number.isInteger(v.heavyWheelSetCount))return [['SS wheel sets',format(v.wheelsAmount)]];
 const rows=[['4×4 wheel sets · '+v.heavyWheelSetCount+' set(s)',format(v.heavyWheelsAmount)]];
 if(v.extraWheelSetCount>0)rows.push(['2×2 extra wheels · '+v.extraWheelSetCount+' pc',Number.isFinite(v.extraWheelsAmount)?format(v.extraWheelsAmount):'Price to be confirmed']);
 return rows;
}
function hingeLabel(v){
 return Number.isInteger(v.hingeCount)&&v.hingeCount>0?'SS hinges · '+v.hingeCount+' pcs':'SS hinges';
}
function matchingResult(p,v,pattern){
 return v&&v.widthMm===p.widthMm&&v.heightMm===p.heightMm&&v.movement===p.movement&&
  v.installationRegion===p.installationRegion&&v.handle===p.handle&&v.coated===p.coated&&v.hardwarePolicy===HEAVY&&(!pattern||v.pattern===pattern)&&
  (p.movement!=='combo'||v.slidingWidthMm===p.slidingWidthMm);
}
function checkedTotal(p,v){
 if(!v||!Number.isFinite(v.supplyTotal)||v.supplyTotal<=0)return null;
 const needsInstall=p.installationRegion==='hyderabad'||p.installationRegion==='telangana';
 const install=v.installationAmount;
 if(p.installationRegion&&(needsInstall?!(Number.isFinite(install)&&install>0):install!==null&&install!==undefined&&install!==0))return null;
 if(![v.gateWeightKg,v.gateAmount,v.coatingAmount,v.hingesAmount,v.wheelsAmount].every(x=>Number.isFinite(x)&&x>=0)||
    (p.movement!=='swing'&&!(Number.isFinite(v.trackRailAmount)&&v.trackRailAmount>=0))||
    (v.extraWheelSetCount>0&&!Number.isFinite(v.extraWheelsAmount)))return null;
 const cents=x=>Math.round(x*100);
 const supplyParts=cents(v.gateAmount)+cents(v.coatingAmount)+cents(v.hingesAmount)+cents(v.wheelsAmount)+(p.movement==='swing'?0:cents(v.trackRailAmount));
 if(Math.abs(cents(v.supplyTotal)-supplyParts)>1)return null;
 return (cents(v.supplyTotal)+cents(install||0))/100;
}
function quoteItem(p,v,labels,drawing,photo){
 const amount=checkedTotal(p,v),pricePending=amount===null,known=v||{},install=known.installationAmount;
 if(pricePending&&(!/^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(drawing)||drawing.length>=100000))return null;
 const area=p.widthMm*p.heightMm/(F*F);
 const size=p.widthMm+' × '+p.heightMm+' mm';
 const currency=x=>'INR '+new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(x);
 const rows=[
  ['Design',labels.design],['Opening type',labels.movement],['Clear opening',size],['Area',area.toFixed(2)+' sq ft'],
  ...(p.movement==='combo'?[['Sliding / swing widths',p.slidingWidthMm+' / '+(p.widthMm-p.slidingWidthMm)+' mm']]:[]),
   ...(Number.isFinite(known.handleHeightMm)?handleRows(known,p.handle):[['MS pull handles',(p.handle==='full-height'?'Full door height':'Standard')+' · 25 × 25 × 1.6 mm, both sides']]),
  ['Material',labels.style==='open-vertical-louvers'?'Open vertical MS louvers with geometric centre':material],
  ['Hollow pipe brand','APL Apollo or Tata MS hollow sections, depending on selected stock.'],
  ...(!['open-vertical-louvers','vertical-bands'].includes(labels.style)?[['Solid sections','Regular mild-steel solid bars where specified; no mill stamp is promised on solid bars.']]:[]),
  ...sectionRows(labels.style),...weightRows(known,labels.style),['Finish',labels.finish],
  ['Marking note','Hollow stock above 15 × 15 mm can carry sparse mill marks. Some marks may remain visible after coating; not every cut piece carries a mark.'],
  ...(p.movement!=='sliding'?[['Hinge preference',labels.hinge],['Wall / post fixing',labels.fixing]]:[]),
  ...(p.movement!=='swing'?[['Track and rail','100 × 40 × 5 mm MS C-channel + Ø20 mm SS304 rail'],['Wheel preference',labels.wheel],...(Number.isFinite(known.trackLengthMm)&&known.trackLengthMm>0?[['Track run',known.trackLengthMm+' mm']]:[])]:[]),
  ...(pricePending?[
    ...(p.movement!=='sliding'&&Number.isInteger(known.hingeCount)&&known.hingeCount>0?[[hingeLabel(known),'Stainless steel']]:[]),
    ...wheelsRows(known,p.movement,()=>null).filter(([name])=>/set\(s\)|extra wheels/.test(name)).map(([name])=>[name,'Price pending']),
    ['Installation',p.installationRegion==='hyderabad'||p.installationRegion==='telangana'?labels.region+' · price pending':'Not included (supply only)'],
   ]:[
    ['Gate fabrication',currency(v.gateAmount)],
    ...(p.coated?[['Powder coating',currency(v.coatingAmount)]]:[]),
    ...(p.movement!=='sliding'?[[hingeLabel(v),currency(v.hingesAmount)]]:[]),
    ...(p.movement!=='swing'?[['C-channel + SS304 rail',currency(v.trackRailAmount)],...wheelsRows(v,p.movement,currency)]:[]),
    ['Supply subtotal',currency(v.supplyTotal)],['Installation',install>0?labels.region+' · '+currency(install):'Not included (supply only)'],
   ]),
  ['Exclusions','Lock, concrete and civil works excluded. GST shown separately.']
 ].filter(row=>row[1]);
 return {productKey:labels.key,productName:labels.title,category:'Iron Gates',pageUrl:labels.url,
  area:size,qty:1,amount:pricePending?'Price pending':rupees.format(amount),exactAmount:amount??0,pricePending,
  details:rows.map(([label,value])=>({label,value})),
  gateEstimate:{drawing,photo:photoPath.test(photo||'')?photo:'',widthMm:p.widthMm,heightMm:p.heightMm,selection:labels.selection,pricePending}};
}
const rupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
function pricingPattern(style,weightBasis){
 if(weightBasis==='legacy-sliding-reference')return 'legacy-sliding-reference';
 return ['vertical-bands','horizontal-scroll','privacy-board','geometric-panels','open-vertical-louvers'].includes(style)?style:null;
}
function config(v){
 const k=v.unit==='mm'?1:F,n=x=>x===''?NaN:Math.round(Number(x)*k);
 const widthMm=n(v.width),heightMm=n(v.height),movement=v.movement;
 const policy=v.hardwarePolicy===HEAVY;
 const maxWidth=policy?(movement==='swing'?3048:20000):6096;
 if(!Number.isFinite(widthMm)||!Number.isFinite(heightMm)||widthMm<2438||widthMm>maxWidth||heightMm<900||heightMm>3200)return null;
 if(!['swing','sliding','combo'].includes(movement))return null;
 const slidingWidthMm=movement==='combo'?n(v.sliding):null;
 if(movement==='combo'&&!(slidingWidthMm>=900&&widthMm-slidingWidthMm>=750&&(!policy||widthMm-slidingWidthMm<=1524)))return null;
 return {widthMm,heightMm,movement,slidingWidthMm,coated:v.finish!=='uncoated',installationRegion:v.region};
}
function elevation(p,style,finish,mobile=false,motionEnabled=false){
 const w=p.widthMm,h=p.heightMm,track=p.movement!=='swing',combo=p.movement==='combo',fac=Math.min(520/w,248/h);
 const a=w*fac,b=h*fac,x=(720-a-(track?100:0))/2,y=320-b;
 const tall=style==='vertical-bands'||style==='geometric-panels';
 const closed=style==='privacy-board'||style==='geometric-panels';
 const colour=ink[finish]||ink.black;
 const n=v=>Number(v.toFixed(2));
 const rect=(x,y,w,h,f,s='#25282a')=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+f+'" stroke="'+s+'" stroke-width="1"/>';
 const line=(x,y,a,b,col,sw=1.5)=>'<path d="M'+n(x)+' '+n(y)+'L'+n(a)+' '+n(b)+'" stroke="'+col+'" stroke-width="'+sw+'"/>';
 const hLen=p.handle==='full-height'?h:Math.min(h,3*F);
 const hMid=p.handle==='full-height'?h/2:Math.min(h-hLen/2,Math.max(hLen/2,1000));
 const pull=x=>rect(x-12.5*fac,y+b-(hMid+hLen/2)*fac,25*fac,hLen*fac,'#666f72','#383c3b');
 const sw=(p.slidingWidthMm||w)*fac;
 const sections=combo?[a-sw,sw]:p.movement==='swing'?[a/2,a/2]:[a];
 let shapes='',offset=0; const pivots=[],slides=[];
 const isFloral=style==='vertical-bands';
 // Front elevation of the published reference: two louver bays, a high lattice
 // band and lattice outer jambs; floral cut-outs repeat on the right of each bay.
 const floralRim=h=>Math.max(4,Math.min(9,h*.038));
 function floralLeaf(l,t,w,h,bays,leftEdge,rightEdge,recessed){
  const rim=floralRim(h), head=h*.19, jamb=Math.min(w*.13,h*.14);
  const left=leftEdge?jamb:0,right=rightEdge?jamb:0;
  let out=rect(l,t,w,h,colour)+(recessed?'<g data-motion-infill="1">':'')+rect(l+rim,t+rim,w-rim*2,h-rim*2,'#e8e1d4');
  out+=rect(l+rim,t+rim,w-2*rim,head,'url(#floral-lattice)');
  if(left)out+=rect(l+rim,t+rim+head,left,h-2*rim-head,'url(#floral-lattice)');
  if(right)out+=rect(l+w-rim-right,t+rim+head,right,h-2*rim-head,'url(#floral-lattice)');
  const bayWidth=(w-2*rim-left-right)/bays, top=t+rim+head, height=h-2*rim-head;
  for(let j=0;j<bays;j++){
   const x0=l+rim+left+j*bayWidth,inner=bayWidth-rim*2,bh=height-rim*2;
   out+=rect(x0,top,bayWidth,height,colour)+rect(x0+rim,top+rim,inner,bh,'#eee8dc');
   const band=Math.max(6,inner*.23),louver=inner-band;
   const count=Math.max(4,Math.min(18,Math.floor(louver/5)));
   for(let k=0;k<count;k++){
    const pitch=louver/count;
    out+=rect(x0+rim+k*pitch,top+rim,Math.max(1,pitch*.77),bh,colour);
   }
   const bx=x0+rim+louver,cy=top+rim,cx=bx+band*.49;
   out+=rect(bx,cy,band,bh,colour);
   out+='<path d="M'+n(cx)+' '+n(cy+bh*.06)+' Q'+n(cx+band*.19)+' '+n(cy+bh*.23)+' '+n(cx)+' '+n(cy+bh*.43)+' T'+n(cx)+' '+n(cy+bh*.93)+'" fill="none" stroke="#e6ddc9" stroke-width="1.25"/>';
   for(let k=0;k<7;k++){
    const yy=cy+bh*(.14+k*.115), side=k%2?1:-1,dx=band*.29*side,dy=bh*.04;
    out+='<path d="M'+n(cx)+' '+n(yy)+' Q'+n(cx+dx*.88)+' '+n(yy-dy*1.45)+' '+n(cx+dx)+' '+n(yy-dy)+' Q'+n(cx+dx*.9)+' '+n(yy+dy*.3)+' '+n(cx)+' '+n(yy)+'Z" fill="#e6ddc9"/>';
   }
  }
  return out+(recessed?'</g>':'');
 }
 for(let i=0;i<sections.length;i++){
  const leafW=sections[i]-4,l=x+offset+2,t=8,ix=l+t,iy=y+t,iw=leafW-2*t,ih=b-2*t;
  const from=offset/fac;
  offset+=sections[i];
  const hingedLeaf=!track||(combo&&i===0);
  const clipped=motionEnabled&&!hingedLeaf;
  const endLeaf=clipped?'</g></g>':'</g>';
  if(clipped)shapes+='<g clip-path="url(#wm-runoff)">';
  const depth=(style==='open-vertical-louvers'?75:38)*fac;
  const inset=style==='open-vertical-louvers'?75*fac:isFloral?floralRim(b):t;
  const recessed=motionEnabled&&hingedLeaf&&leafW>2*inset&&b>2*inset;
  shapes+='<g data-motion-part="g'+i+'"'+(recessed?' data-motion-aperture="' + [l+inset,y+inset,l+leafW-inset,y+b-inset].map(n).join(' ') + '" data-motion-depth="'+n(depth)+'" data-motion-bounds="'+n(y)+' '+n(y+b)+'" data-motion-frame="'+colour+'"':'')+'>';
  if(hingedLeaf)pivots.push(['g'+i,l,l+leafW,y,y+b,i?'R':'L'].join(' '));
  slides.push(['g'+i,from,offset/fac,hingedLeaf?0:sections[i]/fac,i].join(' '));
  if(style==='open-vertical-louvers'){
   const outer=75*fac,face=25*fac,pitch=88*fac;
   const clear=leafW-2*outer, left=l+outer, top=y+outer, height=b-2*outer;
   const count=Math.max(0,1+Math.floor((clear-face)/pitch));
   shapes+=rect(l,y,leafW,b,colour)+(recessed?'<g data-motion-infill="1">':'')+rect(left,top,clear,height,'#eeeae0');
   const spare=Math.max(0,clear-(face+(count-1)*pitch));
   for(let j=0;j<count;j++)shapes+=rect(left+spare/2+j*pitch,top,face,height,colour);
   const mx=l+leafW/2,my=y+b/2,half=Math.min(120*fac,leafW*.18,b*.2);
   shapes+='<path d="M'+n(mx-half)+' '+n(my)+'L'+n(mx)+' '+n(my-half)+'L'+n(mx+half)+' '+n(my)+'L'+n(mx)+' '+n(my+half)+'Z" fill="#e8e1d4" stroke="'+colour+'" stroke-width="2"/>';
   if(recessed)shapes+='</g>';
   const hinged=!track||(combo&&i===0);
   if(hinged)for(const at of [.18,.8])shapes+=rect((i===1?l+leafW:l)-3,y+b*at,6,12,'#9da1a2');
   shapes+=pull(i===1?l+8:l+leafW-8);
   if(!hinged)for(const at of [.21,.79])shapes+='<circle cx="'+n(l+leafW*at)+'" cy="325" r="6" fill="#393e43" stroke="#92969b"/>';
   shapes+=endLeaf;continue;
  }
  if(isFloral){
   const isHinged=!track||(combo&&i===0);
   const bays=(!isHinged&&(!combo||leafW>180))?2:1;
   shapes+=floralLeaf(l,y,leafW,b,bays,i===0,i===sections.length-1,recessed);
   const handleX=i===1&&!track?l+9:l+leafW-9;
   shapes+=pull(handleX);
   if(isHinged)for(const at of [.18,.8])shapes+=rect((i===1?l+leafW:l)-3,y+b*at,6,12,'#9da1a2');
   if(!isHinged)for(const at of [.21,.79])shapes+='<circle cx="'+n(l+leafW*at)+'" cy="325" r="6" fill="#393e43" stroke="#92969b"/>';
   shapes+=endLeaf;continue;
  }
  shapes+=rect(l,y,leafW,b,colour)+(recessed?'<g data-motion-infill="1">':'')+rect(ix,iy,iw,ih,closed?'#d9d7ce':'#f5f1e8');
  const frame=style==='privacy-board'||style==='vertical-bands'?Math.min(21,ih*.13):0;
  if(frame)shapes+=rect(ix,iy,iw,frame,'url(#mesh)')+rect(ix,iy+frame,frame,ih-frame,'url(#mesh)');
  const top=iy+frame, body=ih-frame, x0=ix+frame, usable=iw-frame;
  const bands=style==='geometric-panels'?4:style==='privacy-board'?0:2, band=usable*(style==='geometric-panels'?.24:.15);
  if(tall&&!closed){
   for(let j=1;j<19;j++)shapes+=line(x0+usable*j/19,top,x0+usable*j/19,top+body,colour,Math.max(2,usable/55));
  }else{
   const k=closed?8:17;
   for(let j=0;j<k;j++)shapes+=rect(x0,top+body*j/k+1,usable,body/k-2,colour);
  }
  for(let j=0;j<bands;j++){
   const center=x0+usable*(j+.5)/bands,l0=center-band/2;
   shapes+=rect(l0,top,band,body,colour);
   for(let z=1;z<9;z++){
    const cy=top+body*z/9,dx=band*.32,dy=Math.min(10,body/22);
    const knot='M'+n(center)+' '+n(cy-dy)+'L'+n(center+dx)+' '+n(cy)+'L'+n(center)+' '+n(cy+dy)+'L'+n(center-dx)+' '+n(cy)+'Z';
    const scroll='M'+n(center)+' '+n(cy-dy)+' Q'+n(center-dx*1.4)+' '+n(cy-dy*.25)+' '+n(center)+' '+n(cy+dy)+' Q'+n(center+dx*1.5)+' '+n(cy+dy*.3)+' '+n(center+dx*.43)+' '+n(cy-.6);
    shapes+='<path d="'+(style==='geometric-panels'?knot:scroll)+'" fill="none" stroke="#dbd2c0" stroke-width="1.5"/>';
   }
  }
  if(recessed)shapes+='</g>';
  const hinged=!track||(combo&&i===0), hx=i===1?l+6:l+leafW-6;
  if(hinged){for(const f of [.19,.78])shapes+=rect((i===1?l+leafW:l)-3,y+b*f,6,12,'#9da1a2');}
  shapes+=pull(hx);
  if(track&&i===sections.length-1)for(const f of [.22,.78])shapes+='<circle cx="'+n(l+leafW*f)+'" cy="325" r="6" fill="#393e43" stroke="#92969b"/>';
  shapes+=endLeaf;
 }

 const jamb=(at,side,head,foot)=>{
  const pw=12,px=at+(side<0?-pw:0);
  const r=(xx,yy,w,h,fill)=>'<rect x="'+n(xx)+'" y="'+n(yy)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+fill+'"/>';
  let marks='';
  for(let yy=head+12;yy<foot;yy+=12)marks+=r(px,yy,pw,.5,'#a8a69f');
  return '<g data-wm-jamb="'+(side<0?'left':'right')+'" pointer-events="none">'+r(px,head,pw,foot-head,'#d2cfca')+r(px+(side<0?pw-2:0),head,2,foot-head,'#aaa8a0')+marks+'</g>';
 };
 const floor=line(45,334,675,334,'#d5c8b4');
 const rail=track?line(combo?x+a-sw:x,332,x+a+100,332,'#5d6772',3):'';
 const viewWidth=a+(track?118:20),pad=Math.max(0,185-viewWidth)/2;
 const box=mobile?[x-(motionEnabled?18:10)-pad,y-8,viewWidth+(motionEnabled?16:0)+2*pad,393-y+8]:[0,0,720,405];
 if(motionEnabled&&pivots.length){
  const old=box[1];box[1]=Math.min(old,y-.18*Math.max(...sections)-9);box[3]+=old-box[1]+34;
 }
 const motion=(track?' data-sliding-demo="gate '+x+' '+fac+' 0 '+w+' 341" data-motion-layout="'+slides.join('|')+'"':'')+
  (pivots.length?' data-pivot-scale="'+fac+' '+fac+'" data-pivot-plan-y="405" data-pivot-layout="'+pivots.join('|')+'"':'');
 return '<svg'+(motionEnabled?motion:'')+' xmlns="http://www.w3.org/2000/svg" width="'+n(box[2])+'" height="'+n(box[3])+'" viewBox="'+box.map(n).join(' ')+'"><defs>'+(motionEnabled&&track?'<clipPath id="wm-runoff"><rect x="'+n(x)+'" y="'+n(y-2)+'" width="'+n(a)+'" height="'+n(b+17)+'"/></clipPath>':'')+'<pattern id="mesh" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 6L6 0 12 6 6 12Z" fill="#f1ede3" stroke="'+colour+'" stroke-width="1.5"/></pattern><pattern id="floral-lattice" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#eee8dc"/><path d="M-5 5L5 -5M0 10L10 0M5 15L15 5M-5 5L5 15M0 0L10 10M5 -5L15 5" fill="none" stroke="'+colour+'" stroke-width="1"/></pattern></defs><rect width="720" height="405" rx="12" fill="#f8f5ed"/>'+floor+rail+shapes+ (motionEnabled?jamb(x,-1,y-4,y+b+2)+jamb(x+a,1,y-4,y+b+2):'')+line(x,355,x+a,355,'#856749')+line(x,350,x,360,'#856749')+line(x+a,350,x+a,360,'#856749')+'<text x="'+n(x+a/2)+'" y="379" text-anchor="middle" fill="#51483c" font-family="system-ui" font-size="15">'+w+' × '+h+' mm clear opening</text></svg>';
}
if(typeof module!=='undefined')module.exports={config,elevation,quoteItem,checkedTotal,pricingPattern,sectionRows,weightRows,wheelsRows};
const D=env.document,R=D?.querySelector('[data-mixed-gate]');if(!R)return;
const form=R.querySelector('form'), f=n=>form.elements.namedItem(n), pic=R.querySelector('[data-mixed-drawing]'), status=R.querySelector('[data-mixed-status]'), results=R.querySelector('[data-mixed-results]'), split=R.querySelector('[data-mixed-split]'), quote=R.querySelector('[data-mixed-quote]');
const sectionsOut=R.querySelector('[data-mixed-materials]');
const deepDesign=new URLSearchParams(env.location.search).get('design');
if(deepDesign==='open-vertical-louvers'&&[...f('pattern').options].some(o=>o.value===deepDesign))f('pattern').value=deepDesign;
const add=R.querySelector('[data-add-gate-quote]'),view=R.querySelector('[data-view-gate-quote]'),quoteStatus=R.querySelector('[data-gate-quote-status]');
const gateEvents=env.createIronCalculatorTracking?.(R);
const path=env.location.pathname.replace(/\.html$/,'').replace(/\/$/,'');
let timer,active,version=0,unit=f('unit').value,priced=null,editing=null;
const label=(name)=>f(name).selectedOptions[0]?.text||'';
const hardwareLabel=(selector)=>{const select=R.querySelector(selector);return select?.hidden?'':select?.selectedOptions[0]?.text||'';};
function restore(){
 const store=env.WoodenMaxQuoteStore,id=store?.getEditing(),item=id&&store.get(id);
 if(!add||!item?.gateEstimate?.selection||!item.pageUrl.startsWith(path+'#'))return;
 const saved=item.gateEstimate.selection;editing=id;
 for(const name of ['unit','width','height','movement','sliding','pattern','finish','region','handle'])f(name).value=saved[name]??(name==='handle'?'standard':'');
 unit=f('unit').value;
 for(const [selector,key] of [['[data-hinge-choice]','hinge'],['[data-fixing-choice]','fixing'],['[data-wheel-choice]','wheel']]){
  const select=R.querySelector(selector);
  if(select&&saved[key]){select.value=saved[key];select.dispatchEvent(new Event('input',{bubbles:true}));}
 }
 f('movement').dispatchEvent(new Event('input',{bubbles:true}));
 add.textContent='Update Quote Item';quoteStatus.textContent='Editing saved gate. Update to save these changes.';
}
if(add){
 view.addEventListener('click',()=>env.WoodenMaxQuote?.openCart());
 D.addEventListener('wm-edit-gate-estimate',()=>{restore();R.scrollIntoView({block:'start'});});
 D.addEventListener('DOMContentLoaded',restore,{once:true});
 add.addEventListener('click',()=>{
  if(!priced)return;
  const store=env.WoodenMaxQuoteStore;if(!store){quoteStatus.textContent='Quote is unavailable. Reload and try again.';return;}
  const {p,v,style,finish}=priced;
  const button=[...D.querySelectorAll('[data-mixed-photo-pattern]')].find(b=>b.dataset.mixedPhotoPattern===style);
  const photo=button?.closest('figure')?.querySelector('img')?.getAttribute('src')?.split('?')[0];
  const selection=Object.fromEntries(['unit','width','height','movement','sliding','pattern','finish','region','handle'].map(n=>[n,f(n).value]));
  for(const [selector,key] of [['[data-hinge-choice]','hinge'],['[data-fixing-choice]','fixing'],['[data-wheel-choice]','wheel']])selection[key]=R.querySelector(selector)?.value||'';
  const labels={title:D.querySelector('main h1')?.textContent.trim()||'CNC Iron Gate',key:path.split('/').pop(),
   url:path+'#gate-configurator',style,design:label('pattern'),movement:label('movement'),finish:label('finish'),region:label('region'),
   hinge:hardwareLabel('[data-hinge-choice]'),fixing:hardwareLabel('[data-fixing-choice]'),wheel:hardwareLabel('[data-wheel-choice]'),selection};
  const item=quoteItem(p,v,labels,'data:image/svg+xml;base64,'+env.btoa(unescape(encodeURIComponent(elevation(p,style,finish)))),photo);
  if(!item)return;
  try {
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
const row=(l,v)=>[[l,'dt'],[v,'dd']].map(([t,tag])=>Object.assign(D.createElement(tag),{textContent:t}));
const gateEnquiry=env.WoodenMaxIronEnquiry?.mount(quote);
function render(){
 gateEnquiry?.();
 clearTimeout(timer);active?.abort();const id=++version;
 const mode=f('movement').value,style=f('pattern').value,finish=f('finish').value,region=f('region').value;
 if(sectionsOut)sectionsOut.replaceChildren(...sectionRows(style).flatMap(([l,v])=>row(l,v)));
 split.hidden=mode!=='combo';f('sliding').disabled=mode!=='combo';
 const base=config({width:f('width').value,height:f('height').value,unit,movement:mode,sliding:f('sliding').value,finish,region,hardwarePolicy:HEAVY});
 const p=base?{...base,handle:f('handle')?.value||'standard',hardwarePolicy:HEAVY}:null;
 results.replaceChildren();quote.removeAttribute('href');priced=null;if(add){add.disabled=true;quoteStatus.textContent='';}
 if(!p){env.WoodenMaxOpening?.mount(pic,null);status.textContent=mode==='swing'?'Double swing: overall opening 2,438–3,048 mm, with each leaf at most 5 ft wide. Height 900–3,200 mm.':mode==='combo'?'Allow 750–1,524 mm for the swing leaf and at least 900 mm for the sliding leaf. Overall width 2,438–20,000 mm and height 900–3,200 mm.':'Sliding: enter width 2,438–20,000 mm and height 900–3,200 mm.';return;}
 gateEnquiry?.({w:p.widthMm,h:p.heightMm,design:style,layout:mode,finish,sliding:p.slidingWidthMm});
 const svg=elevation(p,style,finish,env.matchMedia?.('(max-width: 680px)').matches,true);
 pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 env.WoodenMaxOpening?.mount(pic,svg);
 quote.href='https://wa.me/917895328080?text='+encodeURIComponent('WoodenMax CNC mixed-louver gate | '+f('movement').selectedOptions[0].text+' | '+p.widthMm+' × '+p.heightMm+' mm'+(p.slidingWidthMm?' | Sliding leaf '+p.slidingWidthMm+' mm':'')+' | '+f('pattern').selectedOptions[0].text+' | '+f('finish').selectedOptions[0].text+' | '+f('region').selectedOptions[0].text+' | '+f('handle').selectedOptions[0].text+' pull handles, both sides | Please quote the lock separately.');
 if(add){priced={p,v:null,style,finish};add.disabled=false;}
 status.textContent='Calculating budget amounts… You can save the design while pricing is pending.';
 timer=setTimeout(async()=>{
  const ac=new AbortController();active=ac;const timeout=setTimeout(()=>ac.abort(),9000);
  try{
   const pattern=pricingPattern(style,R.dataset.mixedWeight);
   const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',signal:ac.signal,body:JSON.stringify(pattern?{...p,pattern}:p)});
   if(!res.ok)throw Error();const v=await res.json();if(id!==version)return;
   if(!matchingResult(p,v,pattern)||v.handle!==p.handle||!Number.isFinite(v.handleWeightKg)||(pattern&&v.pattern!==pattern)||v.widthMm!==p.widthMm||v.heightMm!==p.heightMm||v.movement!==mode||v.installationRegion!==region||
      ![v.gateAmount,v.coatingAmount,v.hingesAmount].every(x=>Number.isFinite(x)&&x>=0)||
      !(Number.isFinite(v.wheelsAmount)&&v.wheelsAmount>=0||v.wheelsAmount===null&&v.extraWheelSetCount>0))throw Error();
   if(priced)priced={p,v,style,finish};
   const money=x=>rupees.format(x),complete=checkedTotal(p,v)!==null;
   results.replaceChildren(...[
    ...weightRows(v,style),...handleRows(v,p.handle),
    ['Gate fabrication',money(v.gateAmount)],['Track + SS304 rail',mode==='swing'?'Not applicable':Number.isFinite(v.trackRailAmount)?money(v.trackRailAmount):'C-channel price pending'],
    ...wheelsRows(v,mode,money),...(mode!=='sliding'?[[hingeLabel(v),money(v.hingesAmount)]]:[]),
    ['Powder coating',p.coated?money(v.coatingAmount):'Not selected'],
    ['Supply-only total (before GST)',complete?money(v.supplyTotal):'Pending hardware confirmation'],
    ['Installation (extra)',Number.isFinite(v.installationAmount)?money(v.installationAmount):region==='outside'?'Supply only':'Not selected'],
    ...(complete&&Number.isFinite(v.installationAmount)?[['Supply + installation (before GST)',money(v.supplyTotal+v.installationAmount)]]:[])
   ].flatMap(([l,v])=>row(l,v)));
   if(complete)gateEvents?.result([p,style,finish],v.supplyTotal+(v.installationAmount||0),false);
   status.textContent=complete?'Planning estimate, not a final quote. Confirm support, clearances, wheel ratings and hardware on site.':v.extraWheelSetCount>0&&v.extraWheelsAmount===null?'The full amount is pending the 2×2 extra wheel price. The amounts shown are not a complete supply quote.':'The final amount needs the C-channel price. The displayed line amounts do not include the channel.';
  }catch(_){if(id===version)status.textContent='Price pending. Save the design to your estimate or request a measured quote.';}
  finally{clearTimeout(timeout);}
 },180);
}
form.addEventListener('submit',e=>{e.preventDefault();render();});
form.addEventListener('input',e=>{
 if(e.target===f('movement')&&f('movement').value==='combo'){
  const k=unit==='mm'?1:F,w=Number(f('width').value)*k,a=Number(f('sliding').value)*k;
  if(w>=2438&&(!(a>=900)||w-a<750||w-a>1524)){
   const prefer=w-Math.min(1500,Math.max(750,w*.35));
   f('sliding').value=unit==='mm'?String(Math.round(prefer)):String(+((prefer/F).toFixed(3)));
  }
 }
 if(e.target===f('unit')){
  const next=f('unit').value;
  if(unit!==next)for(const k of ['width','height','sliding']){
   const a=Number(f(k).value);if(a>0)f(k).value=next==='ft'?String(+(a/F).toFixed(3)):String(Math.round(a*F));
  }
  unit=next;
 }
 render();
});
D.querySelectorAll('[data-mixed-photo-pattern]').forEach(b=>b.addEventListener('click',()=>{f('pattern').value=b.dataset.mixedPhotoPattern;render();pic.scrollIntoView({behavior:env.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}));
render();
})(typeof window==='undefined'?globalThis:window);
