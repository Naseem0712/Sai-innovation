(function(env) {
  'use strict';
  const FT=304.8, SHEET_SQFT=32, SHEET_KG=28, SHEET_RATE=450;
  // Billing and nominal surface mass are separate: the workshop's 32 sq ft
  // billing unit is not the same as its 8 ft × 3 ft 4 in physical stock reference.
  const STOCK_PHYSICAL_SQFT=8*(3+4/12);
  const splits={'1:1':1,'1:2':1,'2:1':1,'1:3':2,'3:1':2,'1:4':2,'4:1':2,'2:2':2,'2:3':2,'3:2':2,'3:3':2};
  const units=(a,b)=>Math.max(0,Math.ceil(a/b-1e-10));
  const tubeKgM=(a,b,t)=>(a*b-(a-2*t)*(b-2*t))*.00785;
  function estimate(p) {
    const {w,h,mode}=p, fold=mode==='fold', slide=+p.slide;
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<900||w>20000||h<900||h>3200||
      !['swing','combo','fold'].includes(mode)||mode==='swing'&&w/2>1524||
      mode==='combo'&&!(slide>=900&&w-slide>=750&&w-slide<=1524)||
      fold&&(w>6500||!Object.hasOwn(splits,p.split))) return null;
    const [l,r]=fold?p.split.split(':').map(Number):[1,1];
    const widths=fold?Array(l+r).fill(w/(l+r)):mode==='combo'?[w-slide,slide]:[w/2,w/2];
    if(widths.some(v=>v<200)) return null;
    const covered=Number(p.covered);
    if(!Number.isFinite(covered)||covered<=0||covered>100)return null;
    const ot=+p.outer, it=+p.inner, rate=+p.rate;
    const hasWalls=ot>=1&&ot<=6&&it>=1&&it<=4;
    const a=w*h/FT**2, coverage=mode==='swing'?1:covered/100;
    const coverageByLeaf=mode==='combo'?[1,(w*coverage-widths[0])/widths[1]]:widths.map(()=>coverage);
    if(coverageByLeaf.some(x=>x<0||x>1))return null;
    const coveredSqft=a*coverage, count=units(a,SHEET_SQFT);
    let totalSteel=0, estimatedSlideKg=0, supports=0;
    for(let i=0;i<widths.length;i++) {
      const width=widths[i], span=p.orientation==='vertical'?h-200:width-200;
      const length=p.orientation==='vertical'?width-200:h-200;
      const bars=Math.max(0,units(span,FT*1.5)-1);supports+=bars;
      // Nominal hollow sections plus existing 3 ft both-face handle allowance.
      const steel=hasWalls?(2*(width+h)*tubeKgM(100,50,ot)+bars*length*tubeKgM(25,25,it))/1000+7.5:null;
      if(steel!==null)totalSteel+=steel;
      if(mode==='combo'&&i===1&&steel!==null)estimatedSlideKg=steel+width*h/FT**2*coverageByLeaf[i]*SHEET_KG/STOCK_PHYSICAL_SQFT;
    }
    const purchasedKg=count*SHEET_KG, installedKg=coveredSqft*SHEET_KG/STOCK_PHYSICAL_SQFT;
    const projectedSlideWeight=mode==='combo'&&hasWalls?estimatedSlideKg:null;
    // Secondary grille weight must be supplied from the final bill of materials for combo wheel selection.
    const extra=String(p.grilleKg??'').trim()===''?null:Number(p.grilleKg);
    const wheelLoad=projectedSlideWeight!=null&&extra!=null&&extra>=0?projectedSlideWeight+extra:null;
    const wheelSets=wheelLoad===null?null:units(Math.min(wheelLoad,1000),500);
    const extraWheels=wheelLoad===null?null:units(Math.max(0,wheelLoad-1000),200);
    const hardware=[];
    if(mode==='swing'||mode==='combo')hardware.push(['SS hinges · 4 per swing leaf',2000*(mode==='swing'?2:1)]);
    if(mode==='combo') {
      const run=2*slide, channelKg=run*(100+2*(40-5))*5*.00000785;
      const railStock=units(run,10*FT)*10, railKg=railStock*FT*Math.PI*10**2*.00000793;
      hardware.push(['100 × 40 × 5 mm MS channel · '+(run/FT).toFixed(2)+' running ft',channelKg*220],
        ['20 mm SS304 rail · '+railStock+' ft billed',railKg*320],
        ['Sliding wheels'+(wheelSets===null?'':' · '+wheelSets+' × 4×4 sets'+(extraWheels?', '+extraWheels+' extra wheels':'')),
         wheelSets===null?null:3500*wheelSets+1250*extraWheels]);
    }
    if(fold) {
      hardware.push(['Hinge sets · one per folding leaf',1500*widths.length]);
      if(p.foldMode==='overhead'){
        const run=units(w,10*FT)*10;
        hardware.push(['Top C-track · '+run+' ft billed',run*200],['Top guide wheels · '+splits[p.split]+' pcs',splits[p.split]*1450],
          ['18-inch tower bolts · '+widths.length+' pcs',widths.length*1500]);
      }
    }
    const sheetPrice=count*SHEET_SQFT*SHEET_RATE;
    const steelAmount=hasWalls&&rate>0?totalSteel*rate:null;
    return {a,coveredSqft,count,purchasedKg,installedKg,sheetPrice,widths,coverageByLeaf,supports,
      totalSteel:hasWalls?totalSteel:null,steelAmount,projectedSlideWeight,wheelLoad,wheelSets,extraWheels,hardware,
      // Open decorative grille work, fitting, coatings, and GST excluded.
      subtotal:steelAmount===null||hardware.some(([,v])=>v===null)?null:sheetPrice+steelAmount+hardware.reduce((s,[,v])=>s+v,0)};
  }
  function drawing(p,q) {
    const k=Math.min((p.mode==='combo'?470:570)/p.w,210/p.h), x=64,y=60, xEnd=x+p.w*k, bottom=y+p.h*k;
    const n=v=>+v.toFixed(3), rect=(a,b,c,d,fill,stroke='#242725',sw=1)=>'<rect x="'+n(a)+'" y="'+n(b)+'" width="'+n(Math.max(0,c))+'" height="'+n(Math.max(0,d))+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
    const line=(a,b,c,d,color,sw=1)=>'<path d="M'+n(a)+' '+n(b)+'L'+n(c)+' '+n(d)+'" fill="none" stroke="'+color+'" stroke-width="'+sw+'"/>';
    let left=0, shapes='', pivot=[], folds=[], sliders=[];
    const [l]=p.mode==='fold'?p.split.split(':').map(Number):[0];
    q.widths.forEach((width,i)=>{
      const sid='h'+i,a=x+left*k,b=width*k, h=p.h*k, j=Math.min(10,Math.max(3,50*k));
      const fx=a+j, fy=y+j, fw=b-2*j, fh=h-2*j;
      const fill='url(#hplwood)', share=q.coverageByLeaf[i];
      let s=rect(a,y,b,h,'#353936')+rect(fx,fy,fw,fh,'#eeeae1');
      if(p.mode==='fold') {
        const band=fh*share/2, cy=fy+fh/2, cx=fx+fw/2, half=Math.min(fw,fh-2*band)*.29;
        s+=rect(fx,fy,fw,band,fill)+rect(fx,fy+fh-band,fw,band,fill);
        if(half>0)s+=line(fx,cy,fx+fw,cy,'#333834',3)+rect(cx-half,cy-half,2*half,2*half,'none','#333834',3)+rect(cx-half*.52,cy-half*.52,half*1.04,half*1.04,'#eeeae1','#333834',3);
        folds.push([sid,left,left+width,i<l?'L':'R'].join(' '));
      } else {
        if(share<1){
          const exposed=fw*(1-share), c=Math.max(3,Math.min(28,Math.floor(exposed/5)));
          for(let t=1;t<c;t++)s+=line(fx+exposed*t/c,fy,fx+exposed*t/c,fy+fh,'#777a75',2.1);
        }
        const band=fw*share;
        if(band>0){
          const ax=fx+fw-band, vertical=p.orientation==='vertical';
          s+=rect(ax,fy,band,fh,fill);
          for(let t=1;t<6;t++)s+=vertical?line(ax+band*t/6,fy,ax+band*t/6,fy+fh,'#573020',1.25):line(ax,fy+fh*t/6,ax+band,fy+fh*t/6,'#573020',1.25);
        }
        if(p.mode==='swing'||i===0)pivot.push([sid,n(a),n(a+b),n(y),n(bottom),i?'R':'L'].join(' '));
        if(p.mode==='combo')sliders.push([sid,left,left+width,i?Math.min(width,96/k):0,0].join(' '));
      }
      const hx=i===0?a+b-j*2:a+j*2;
      s+=line(hx,y+h*.42,hx,y+h*.65,'#c2c8c1',2.8);
      shapes+='<g data-motion-part="'+sid+'">'+s+'</g>';left+=width;
    });
    const base=p.mode==='fold'?'fold':p.mode==='combo'?'gate':null;
    const meta=(base?' data-sliding-demo="'+[base,x,k,0,p.w,bottom].join(' ')+'"':'')+
      (folds.length?' data-fold-layout="'+folds.join('|')+'" data-fold-plan-y="'+(bottom+38)+'"':'')+
      (sliders.length?' data-motion-layout="'+sliders.join('|')+'"':'')+
      (pivot.length?' data-pivot-layout="'+pivot.join('|')+'" data-pivot-scale="'+k+' '+k+'" data-pivot-plan-y="'+(bottom+34)+'"':'');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 '+n(bottom+69)+'"'+meta+'><defs><pattern id="hplwood" width="62" height="42" patternUnits="userSpaceOnUse"><rect width="62" height="42" fill="#aa734a"/><path d="M0 4Q19 0 37 5T62 7 M0 18Q22 23 43 17T62 19 M0 30Q21 27 40 33T62 35" stroke="#6e432f" opacity=".4" fill="none"/></pattern></defs>'+
      rect(0,0,720,bottom+69,'#f9f6ed','none')+shapes+line(x,bottom+8,xEnd+(p.mode==='combo'?100:0),bottom+8,'#686d67',p.mode==='combo'?3:1)+
      '<text x="'+n((x+xEnd)/2)+'" y="'+n(bottom+61)+'" text-anchor="middle" font-size="15" fill="#41382f">'+p.w+' × '+p.h+' mm opening · illustrative</text></svg>';
  }
  if(typeof module!=='undefined')module.exports={estimate,drawing,SHEET_SQFT};
  const doc=env.document, root=doc?.querySelector('[data-wm-hpl-gate]');
  if(!root)return;
  root.innerHTML='<form class="hpl-gate-fields" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(165px,100%),1fr));gap:.7rem">'+
    '<label>Gate operation<select name="mode"><option value="swing">Double swing</option><option value="combo">Swing + sliding</option><option value="fold">Bifold / folding</option></select></label>'+
    '<label>Width (mm)<input name="w" type="number" min="900" max="20000" value="3000" required></label>'+
    '<label>Height (mm)<input name="h" type="number" min="900" max="3200" value="1800" required></label>'+
    '<label>Sliding leaf width (mm)<input name="slide" type="number" value="2400" min="900" max="19250"></label>'+
    '<label>Folding hardware<select name="foldMode"><option value="hinged">Hinged bifold</option><option value="overhead">Top-track folding-sliding</option></select></label>'+
    '<label>Folding split<select name="split">'+Object.keys(splits).map(s=>'<option value="'+s+'" '+(s==='2:2'?'selected':'')+'>'+s.replace(':',' + ')+'</option>').join('')+'</select></label>'+
    '<label>HPL coverage on one face (%)<input name="covered" type="number" min="1" max="100" value="65"></label>'+
    '<label>HPL sheet direction<select name="orientation"><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select></label>'+
    '<label>100 × 50 wall (mm)<input name="outer" type="number" min="1" max="6" step="0.1" placeholder="Confirm on quote"></label>'+
    '<label>25 × 25 wall (mm)<input name="inner" type="number" min="1" max="4" step="0.1" placeholder="Confirm on quote"></label>'+
    '<label>Steel fabrication rate (₹/kg)<input name="rate" type="number" min="1" max="10000" step="0.01" placeholder="Enter verified rate"></label>'+
    '<label>Extra sliding grille weight (kg)<input name="grilleKg" type="number" min="0" max="2000" step="0.01" placeholder="Confirm gate weight"></label></form>'+
    '<img alt="HPL iron gate operation preview" style="width:100%;height:auto;max-height:440px;object-fit:contain"><p role="status"></p><dl aria-label="Gate budget breakdown"></dl>'+
    '<p>Budget only. On-site hardware and fit must be confirmed. Decorative grille, coating, site fitting, freight, GST and civil work are excluded; HPL sheet allowance uses the whole opening area on one face. Final stock count depends on cutting and grain direction.</p>'+
    '<a href="/contact?product=hpl-iron-gate" data-hpl-enquiry>Request a measured gate quotation</a>';
  const form=root.querySelector('form'), img=root.querySelector('img'), list=root.querySelector('dl'), status=root.querySelector('[role="status"]');
  for(const el of form.elements)el.style.cssText='display:block;width:100%;max-width:100%;min-width:0;min-height:44px;box-sizing:border-box;font-size:16px';
  const money=n=>n===null?'Confirm on quote':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
  const measure=n=>n===null?'Confirm on quote':Number(n.toFixed(2)).toLocaleString('en-IN');
  let previous='swing';
  function render() {
    const f=form.elements, mode=f.mode.value;
    if(mode!==previous){f.w.value=mode==='combo'?3600:3000;previous=mode;}
    for(const key of ['slide','grilleKg','split','foldMode','covered']){
      const show=key==='split'||key==='foldMode'?mode==='fold':key==='covered'?mode!=='swing':mode==='combo';
      f[key].parentElement.hidden=!show;f[key].disabled=!show;
    }
    const p=Object.fromEntries(new FormData(form));
    p.w=+p.w;p.h=+p.h;if(mode==='swing')p.covered=100;
    const q=form.checkValidity()?estimate(p):null;
    if(!q){list.replaceChildren();img.hidden=true;env.WoodenMaxOpening?.mount(img,null);status.textContent='Check your dimensions, leaf widths and HPL coverage.';return;}
    const svg=drawing(p,q);img.hidden=false;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    env.WoodenMaxOpening?.mount(img,svg);
    status.textContent=q.subtotal===null?'HPL and available hardware below. Confirm the missing inputs to show a partial budget.':'Partial budget below, before GST and exclusions.';
    const rows=[['Gate opening area · HPL billing basis',measure(q.a)+' sq ft'],['HPL covered area · one face',measure(q.coveredSqft)+' sq ft'],
      ['Full HPL sheets',q.count+' × '+SHEET_SQFT+' sq ft billed @ ₹'+SHEET_RATE+'/sq ft'],
      ['HPL sheet cost',money(q.sheetPrice)],['Purchased HPL weight, including offcuts',measure(q.purchasedKg)+' kg'],
      ['Estimated installed HPL weight',measure(q.installedKg)+' kg'],
      ['25 × 25 mm supports at up to 1.5 ft centres',q.supports+' pcs'],
      ['Nominal steel and handles',q.totalSteel===null?'Confirm wall thickness':measure(q.totalSteel)+' kg'],
      ['Steel fabrication',money(q.steelAmount)],...(mode==='combo'?[['Sliding leaf operating weight',q.wheelLoad===null?'Confirm steel and grille weight':measure(q.wheelLoad)+' kg']]:[]),
      ...q.hardware.map(([key,value])=>[key,money(value)]),['Partial budget before GST',money(q.subtotal)]];
    list.replaceChildren(...rows.flatMap(([k,v])=>['dt','dd'].map((tag,i)=>Object.assign(doc.createElement(tag),{textContent:i?v:k}))));
  }
  doc.querySelectorAll('[data-hpl-mode]').forEach(link=>link.addEventListener('click',()=>{
    if(!['swing','combo','fold'].includes(link.dataset.hplMode))return;
    form.elements.mode.value=link.dataset.hplMode;
    render();
  }));
  form.addEventListener('input',render);form.addEventListener('submit',e=>e.preventDefault());
  render();
})(typeof window==='object'?window:globalThis);
