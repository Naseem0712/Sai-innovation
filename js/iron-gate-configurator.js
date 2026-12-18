/* Scoped to the dedicated iron product pages; does not alter any window estimation path. */
(function (env) {
  'use strict';
  const RATE_UNIT = 304.8;
  const TYPES = new Set(['sliding_gate','sliding_swing_gate','swing_gate','folding_door','folding_privacy','fixed_louvers']);
  const ENDPOINT = 'https://weos.allukraft.com/api/public/woodenmax/gate-preview';
  const PALETTE = {
    black:['Matt Black','#282a2d'], anthracite:['Anthracite Grey','#4b5057'],
    champagne:['Champagne Gold','#9e8967'], white:['Traffic White','#edece7'], none:['None (uncoated)','#72777b']
  };
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const fmt=n=>new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(n);
  function dimensions(width,height,unit) {
    const f=unit==='ft'?RATE_UNIT:1;
    const w=Math.round(width*f), h=Math.round(height*f);
    if (![w,h].every(Number.isFinite) || w<900 || w>6500 || h<900 || h>3200) return null;
    return {widthMm:w,heightMm:h};
  }
  function schematic(opts) {
    const {widthMm:w,heightMm:h,type}=opts;
    const sliding=type==='sliding_gate'||type==='sliding_swing_gate';
    const split=type==='sliding_swing_gate';
    const fixed=type==='fixed_louvers';
    const fold=type==='folding_door'||type==='folding_privacy';
    const [colour]=[PALETTE[opts.colour]?.[1]||PALETTE.black[1]];
    const maxW=sliding?430:566,maxH=220,scale=Math.min(maxW/w,maxH/h);
    const a=w*scale,b=h*scale,x=(720-a)/2-(sliding?80:0),y=288-b,pocket=sliding?118:0;
    const stroke=colour==='#edece7'?'#757876':colour;
    const gap=clamp(opts.gapMm||35,4,120);
    let panels=fold?clamp((opts.foldingLeft||0)+(opts.foldingRight||0),2,6):split?2:1;
    const n=x=>Number(x.toFixed(2));
    const bar=(x1,y1,x2,y2,s=3,c=stroke)=>'<path d="M'+n(x1)+' '+n(y1)+'L'+n(x2)+' '+n(y2)+'" stroke="'+c+'" stroke-width="'+s+'"/>';
    const frame=(x,y,w,h)=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" rx="1.8" fill="#eeeae0" fill-opacity=".44" stroke="'+stroke+'" stroke-width="6"/>';
    let infill='';
    for(let i=0;i<panels;i++) {
      const start=split?(i===0?0:.33):(i/panels), fraction=split?(i===0?.33:.67):(1/panels);
      const px=x+a*start,pw=a*fraction;
      infill+=frame(px+5,y+4,pw-10,b-8);
      const horizontal=opts.orientation==='horizontal';
      const count=clamp(Math.round((horizontal?h:w*fraction)/(60+gap)),3,54);
      for(let j=1;j<count;j++) {
        if(horizontal) {const by=y+9+(b-18)*j/count;infill+=bar(px+9,by,px+pw-9,by,Math.min(10,b/(count+1)*.59));}
        else {const bx=px+9+(pw-18)*j/count;infill+=bar(bx,y+9,bx,y+b-9,Math.min(10,pw/(count+1)*.59));}
      }
      if (!fixed && (i===panels-1 || split)) infill+=bar(px+pw-16,y+b*.47,px+pw-16,y+b*.63,4,'#343943');
      if (fold && i) infill+=bar(px,y+10,px,y+b-10,1.4,'#987a43');
      if (sliding && (!split||i===1)) infill+=[.23,.77].map(t=>'<circle cx="'+n(px+pw*t)+'" cy="292" r="4.4" fill="#323a45"/>').join('');
    }
    const label=(x,y,t,anchor='middle',size=15)=>'<text x="'+n(x)+'" y="'+n(y)+'" text-anchor="'+anchor+'" fill="#394453" font-family="system-ui,sans-serif" font-size="'+size+'">'+t+'</text>';
    const track=sliding?bar(x-12,296,x+a+pocket,296,4,'#627182')+bar(x+(split?a*.33:0),304,x+a+pocket,304,1,'#c7ba9d')+label(x+a+pocket-2,325,'Side run-back','end',11):'';
    return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="405" viewBox="0 0 720 405" role="img" aria-label="Concept drawing for configured iron gate or screen"><rect width="720" height="405" fill="#f7f6f2"/><rect x="25" y="25" width="670" height="355" rx="12" fill="#fdfcf9" stroke="#e4dac6"/>'+label(48,55,'DESIGN ELEVATION','start',12)+bar(50,296,669,296,1,'#ddd2be')+infill+track+bar(x,348,x+a,348,1.3,'#91663d')+bar(x,342,x,353,1.3,'#91663d')+bar(x+a,342,x+a,353,1.3,'#91663d')+label(x+a/2,369,fmt(w)+' × '+fmt(h)+' mm')+'</svg>';
  }
  if (typeof module!=='undefined' && module.exports) module.exports={dimensions,schematic,TYPES};
  const doc=env.document;
  if(!doc) return;
  const root=doc.querySelector('[data-iron-configurator]'); if(!root) return;
  const type=root.dataset.type; if(!TYPES.has(type)) return;
  const gateEvents=env.createIronCalculatorTracking?.(root);
  const form=root.querySelector('form'), field=name=>form.elements.namedItem(name);
  const picture=root.querySelector('[data-ig-preview]'), status=root.querySelector('[data-ig-status]');
  const fit=root.querySelector('[data-ig-fit]'), facts=root.querySelector('[data-ig-facts]');
  const quote=root.querySelector('[data-ig-enquiry]'), direct=root.querySelector('[data-ig-location]');
  const colourLabel=root.querySelector('[data-ig-colour-label]');
  let previousUnit=field('unit').value,selectedColour='champagne',pending,active,generation=0;
  const update=(text)=>{status.textContent=text;};
  function showFacts(p,weight,partial) {
    const rows=[['Opening',fmt(p.widthMm)+' × '+fmt(p.heightMm)+' mm'],
      ['Opening area',fmt(p.widthMm*p.heightMm/RATE_UNIT**2)+' sq ft'],['Finish',PALETTE[p.colour][0]]];
    if(Number.isFinite(weight)&&weight>0) rows.push([partial?'Partial weight estimate':'Indicative weight',fmt(weight)+' kg']);
    facts.replaceChildren(...rows.flatMap(row=>row.map((value,i)=>{
      const n=doc.createElement(i?'dd':'dt');n.textContent=value;return n;
    })));
  }
  function showImage(svg,verified) {
    picture.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    env.WoodenMaxOpening?.mount(picture, verified ? svg : null);
    picture.alt=(verified?'CutList elevation: ':'Concept elevation: ')+root.dataset.name;
  }
  function configured() {
    const d=dimensions(Number(field('width').value),Number(field('height').value),field('unit').value);
    if(!d) return null;
    const g=Number(field('gap').value);
    if(!Number.isFinite(g)||g<4||g>120) return null;
    const [left,right]=String(field('fold')?.value||'2:2').split(':').map(Number);
    return {...d,type,colour:selectedColour,infill:root.dataset.infill,orientation:field('orientation').value,gapMm:g,
      ...(field('fold')?{foldingLeft:left,foldingRight:right}:{})};
  }
const gateEnquiry=env.WoodenMaxIronEnquiry?.mount(quote);
  function showQuote(p,warning) {
    gateEnquiry?.(p?{w:p.widthMm,h:p.heightMm,layout:p.type,finish:p.colour,orientation:p.orientation,gap:p.gapMm,fold:p.foldingLeft+':'+p.foldingRight}:null);
    if(!p) { quote.hidden=true; return; }
    const intent='WoodenMax quote request: '+root.dataset.name+' | '+p.widthMm+' × '+p.heightMm+' mm clear opening | '+
      PALETTE[p.colour][0]+' | '+p.orientation+' infill | '+p.gapMm+' mm target gap'+
      (p.foldingLeft!=null?' | '+p.foldingLeft+' + '+p.foldingRight+' leaves':'')+
      (warning?' | Pattern/site review needed':'')+'. My project city and site details: ';
    quote.href='https://wa.me/917895328080?text='+encodeURIComponent(intent);
    quote.hidden=false;
  }
  function setRanges() {
    const ft=field('unit').value==='ft';
    for(const [name,max] of [['width',6500],['height',3200]]) {
      const f=field(name);
      f.min=ft?'2.9527':'900'; f.max=ft?String(max/RATE_UNIT):String(max);f.step=ft?'any':'1';
    }
  }
  async function server(input,token) {
    active=new AbortController();
    const req=active;const timer=setTimeout(()=>req.abort(),6000);
    try {
      const res=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',
        body:JSON.stringify(input),signal:req.signal});
      if(!res.ok) throw Error('Unavailable');
      const d=await res.json();
      if(token!==generation) return;
      if(!d||typeof d.svg!=='string'||d.svg.length>400000||!/^\s*<svg\b/.test(d.svg)) throw Error('Missing drawing');
      if(Number(d.widthMm)!==input.widthMm||Number(d.heightMm)!==input.heightMm) throw Error('Stale dimensions');
      showImage(d.svg,true);
      gateEvents?.result(input,0,true);
      showFacts(input, typeof d.weightKg==='number'?d.weightKg:undefined,d.weightPartial===true);
      const warnings=Array.isArray(d.warnings)?d.warnings.filter(v=>typeof v==='string').slice(0,2):[];
      const warning=warnings.join(' · ');
      fit.hidden=!warning;fit.textContent=warning;
      showQuote(input,warning);
      update('CutList drawing updated. Price and final fit require a project quote.');
    } catch(_) {
      if(token===generation) update('Concept preview shown. CutList drawing is unavailable; you can still request a site-specific quote.');
    } finally {clearTimeout(timer);}
  }
  function schedule() {
    clearTimeout(pending);active?.abort();const revision=++generation;
    const p=configured();
    fit.hidden=true;fit.textContent='';
    if(!p) {facts.replaceChildren();showQuote(null);update('Enter an opening of 900–6,500 mm wide and 900–3,200 mm high, with a 4–120 mm target gap.');return;}
    showImage(schematic(p),false);showFacts(p);showQuote(p);
    update('Updating the CutList drawing…');
    pending=setTimeout(()=>server(p,revision),240);
  }
  form.addEventListener('submit',e=>{e.preventDefault();schedule();});
  form.addEventListener('input',e=>{if(e.target!==field('unit')) {root.querySelectorAll('[data-ig-preset]').forEach(b=>b.setAttribute('aria-pressed','false'));schedule();}});
  field('unit').addEventListener('change',()=>{
    const next=field('unit').value;
    if(previousUnit!==next) {
      ['width','height'].forEach(k=>{const n=Number(field(k).value);if(Number.isFinite(n)&&n>0)
        field(k).value=next==='ft'?String(+((n/RATE_UNIT).toFixed(4))):String(Math.round(n*RATE_UNIT));});
    }
    previousUnit=next;setRanges();schedule();
  });
  root.querySelectorAll('[data-ig-colour]').forEach(btn=>btn.addEventListener('click',()=>{
    const id=btn.dataset.igColour;if(!PALETTE[id]) return;selectedColour=id;
    root.querySelectorAll('[data-ig-colour]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    colourLabel.textContent='Finish: '+PALETTE[id][0];schedule();
  }));
  root.querySelectorAll('[data-ig-preset]').forEach(btn=>btn.addEventListener('click',()=>{
    const [w,h]=btn.dataset.igPreset.split(':').map(Number);
    root.querySelectorAll('[data-ig-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    if(field('unit').value==='ft') {field('width').value=w;field('height').value=h;}
    else {field('width').value=Math.round(w*RATE_UNIT);field('height').value=Math.round(h*RATE_UNIT);}
    schedule();
  }));
  setRanges();schedule();
})(typeof window==='undefined'?globalThis:window);
