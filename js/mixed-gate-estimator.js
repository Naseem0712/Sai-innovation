/* Public quote amounts come from the server; no unit rates in this file. */
((env)=>{
'use strict';
const F=304.8, endpoint='https://weos.allukraft.com/api/public/woodenmax/cnc-louver-estimate';
const ink={black:'#343638',grey:'#606970',white:'#dfded8',uncoated:'#74797c'};
const rupees=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'});
function config(v){
 const k=v.unit==='mm'?1:F,n=x=>x===''?NaN:Math.round(Number(x)*k);
 const widthMm=n(v.width),heightMm=n(v.height),movement=v.movement;
 if(!Number.isFinite(widthMm)||!Number.isFinite(heightMm)||widthMm<2438||widthMm>6096||heightMm<900||heightMm>3200)return null;
 if(!['swing','sliding','combo'].includes(movement))return null;
 const slidingWidthMm=movement==='combo'?n(v.sliding):null;
 if(movement==='combo'&&!(slidingWidthMm>=900&&widthMm-slidingWidthMm>=750))return null;
 return {widthMm,heightMm,movement,slidingWidthMm,coated:v.finish!=='uncoated',installationRegion:v.region};
}
function elevation(p,style,finish){
 const w=p.widthMm,h=p.heightMm,track=p.movement!=='swing',combo=p.movement==='combo',fac=Math.min(520/w,248/h);
 const a=w*fac,b=h*fac,x=(720-a-(track?100:0))/2,y=320-b;
 const tall=style==='vertical-bands'||style==='geometric-panels';
 const closed=style==='privacy-board'||style==='geometric-panels';
 const colour=ink[finish]||ink.black;
 const n=v=>Number(v.toFixed(2));
 const rect=(x,y,w,h,f,s='#25282a')=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+f+'" stroke="'+s+'" stroke-width="1"/>';
 const line=(x,y,a,b,col,sw=1.5)=>'<path d="M'+n(x)+' '+n(y)+'L'+n(a)+' '+n(b)+'" stroke="'+col+'" stroke-width="'+sw+'"/>';
 const sw=(p.slidingWidthMm||w)*fac;
 const sections=combo?[a-sw,sw]:p.movement==='swing'?[a/2,a/2]:[a];
 let shapes='',offset=0;
 for(let i=0;i<sections.length;i++){
  const leafW=sections[i]-4,l=x+offset+2,t=8,ix=l+t,iy=y+t,iw=leafW-2*t,ih=b-2*t;
  offset+=sections[i];shapes+=rect(l,y,leafW,b,colour)+rect(ix,iy,iw,ih,closed?'#d9d7ce':'#f5f1e8');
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
  const hinged=!track||(combo&&i===0), hx=i===1?l+6:l+leafW-6;
  if(hinged){for(const f of [.19,.78])shapes+=rect((i===1?l+leafW:l)-3,y+b*f,6,12,'#9da1a2');}
  shapes+=line(hx,y+b*.47,hx,y+b*.58,'#a4a8a8',4);
  if(track&&i===sections.length-1)for(const f of [.22,.78])shapes+='<circle cx="'+n(l+leafW*f)+'" cy="325" r="6" fill="#393e43" stroke="#92969b"/>';
 }
 const floor=line(45,334,675,334,'#d5c8b4');
 const rail=track?line(combo?x+a-sw:x,332,x+a+100,332,'#5d6772',3):'';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="405" viewBox="0 0 720 405"><defs><pattern id="mesh" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 6L6 0 12 6 6 12Z" fill="#f1ede3" stroke="'+colour+'" stroke-width="1.5"/></pattern></defs><rect width="720" height="405" rx="12" fill="#f8f5ed"/>'+floor+rail+shapes+line(x,355,x+a,355,'#856749')+line(x,350,x,360,'#856749')+line(x+a,350,x+a,360,'#856749')+'<text x="'+n(x+a/2)+'" y="379" text-anchor="middle" fill="#51483c" font-family="system-ui" font-size="15">'+w+' × '+h+' mm clear opening</text></svg>';
}
if(typeof module!=='undefined')module.exports={config,elevation};
const D=env.document,R=D?.querySelector('[data-mixed-gate]');if(!R)return;
const form=R.querySelector('form'), f=n=>form.elements.namedItem(n), pic=R.querySelector('[data-mixed-drawing]'), status=R.querySelector('[data-mixed-status]'), results=R.querySelector('[data-mixed-results]'), split=R.querySelector('[data-mixed-split]'), quote=R.querySelector('[data-mixed-quote]');
let timer,active,version=0,unit=f('unit').value;
const row=(l,v)=>[[l,'dt'],[v,'dd']].map(([t,tag])=>Object.assign(D.createElement(tag),{textContent:t}));
function render(){
 clearTimeout(timer);active?.abort();const id=++version;
 const mode=f('movement').value,style=f('pattern').value,finish=f('finish').value,region=f('region').value;
 split.hidden=mode!=='combo';f('sliding').disabled=mode!=='combo';
 const p=config({width:f('width').value,height:f('height').value,unit,movement:mode,sliding:f('sliding').value,finish,region});
 results.replaceChildren();quote.removeAttribute('href');
 if(!p){status.textContent='Enter 8–20 ft overall width and 900–3,200 mm height. For a combo, reserve at least 900 mm for sliding and 750 mm for the swing leaf.';return;}
 pic.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(elevation(p,style,finish));
 quote.href='https://wa.me/917895328080?text='+encodeURIComponent('WoodenMax CNC mixed-louver gate | '+f('movement').selectedOptions[0].text+' | '+p.widthMm+' × '+p.heightMm+' mm'+(p.slidingWidthMm?' | Sliding leaf '+p.slidingWidthMm+' mm':'')+' | '+f('pattern').selectedOptions[0].text+' | '+f('finish').selectedOptions[0].text+' | '+f('region').selectedOptions[0].text+' | Please quote the lock separately.');
 status.textContent='Calculating budget amounts…';
 timer=setTimeout(async()=>{
  const ac=new AbortController();active=ac;const timeout=setTimeout(()=>ac.abort(),9000);
  try{
   const res=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',signal:ac.signal,body:JSON.stringify(R.dataset.mixedWeight==='legacy-sliding-reference'?{...p,pattern:'legacy-sliding-reference'}:p)});
   if(!res.ok)throw Error();const v=await res.json();if(id!==version)return;
   if(v.widthMm!==p.widthMm||v.heightMm!==p.heightMm||v.movement!==mode||v.installationRegion!==region||
      ![v.gateAmount,v.coatingAmount,v.wheelsAmount,v.hingesAmount].every(x=>Number.isFinite(x)&&x>=0))throw Error();
   const money=x=>rupees.format(x),complete=Number.isFinite(v.supplyTotal);
   results.replaceChildren(...[
    ['Gate fabrication',money(v.gateAmount)],['Track + SS304 rail',mode==='swing'?'Not applicable':Number.isFinite(v.trackRailAmount)?money(v.trackRailAmount):'C-channel price pending'],
    ['SS wheel sets',mode==='swing'?'Not applicable':money(v.wheelsAmount)],['SS hinges',mode==='sliding'?'Not applicable':money(v.hingesAmount)],
    ['Powder coating',p.coated?money(v.coatingAmount):'Not selected'],
    ['Supply-only total (before GST)',complete?money(v.supplyTotal):'Pending track amount'],
    ['Installation (extra)',Number.isFinite(v.installationAmount)?money(v.installationAmount):region==='outside'?'Supply only':'Not selected'],
    ...(complete&&Number.isFinite(v.installationAmount)?[['Supply + installation (before GST)',money(v.supplyTotal+v.installationAmount)]]:[])
   ].flatMap(([l,v])=>row(l,v)));
   status.textContent=complete?'Planning estimate, not a final quote. Confirm support, clearances, hardware and finish on site.':'The final amount needs the C-channel price. The displayed line amounts do not include the channel.';
  }catch(_){if(id===version)status.textContent='Estimate temporarily unavailable. The preview still works; request a measured quote for prices.';}
  finally{clearTimeout(timeout);}
 },180);
}
form.addEventListener('submit',e=>{e.preventDefault();render();});
form.addEventListener('input',e=>{
 if(e.target===f('movement')&&f('movement').value==='combo'){
  const k=unit==='mm'?1:F,w=Number(f('width').value)*k,a=Number(f('sliding').value)*k;
  if(w>=2438&&(!(a>=900)||w-a<750))f('sliding').value=unit==='mm'?String(Math.round(w*.65)):String(+((w*.65/F).toFixed(2)));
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
