(function(env) {
  'use strict';
  const FT=304.8, SHEET_SQFT=32, SHEET_KG=28, SHEET_RATE=450;
  // Billing and nominal surface mass are separate: the workshop's 32 sq ft
  // billing unit is not the same as its 8 ft × 3 ft 4 in physical stock reference.
  const STOCK_L=8*FT, STOCK_W=(3+4/12)*FT, KERF=3, PANEL_GAP=5, RIVET_INSET=25;
  const PANEL_WIDTHS=[9,12,15,16,18,24];
  const STOCK_PHYSICAL_SQFT=STOCK_L*STOCK_W/FT**2;
  // Guillotine cuts preserve grain. Keep both residual rectangles so another
  // piece of this gate can use the offcut. Compare alternate cut orders.
  function packCuts(pieces, sortBy, cutAxis) {
    const bins=[];
    const sorted=[...pieces].sort((a,b)=>sortBy(b)-sortBy(a));
    for(const {length,span} of sorted){
      let best=null;
      bins.forEach((free,bi)=>free.forEach((f,fi)=>{
        if(f.l<length||f.w<span)return;
        const score=f.l*f.w-length*span;
        if(!best||score<best.score)best={f,fi,bi,score};
      }));
      if(!best){const f={l:STOCK_L,w:STOCK_W};bins.push([f]);best={f,fi:0,bi:bins.length-1};}
      const {f,fi,bi}=best, dl=f.l-length-KERF, dw=f.w-span-KERF;
      const next=cutAxis?
        [{l:dl,w:f.w},{l:length,w:dw}]:[{l:f.l,w:dw},{l:dl,w:span}];
      bins[bi].splice(fi,1,...next.filter(r=>r.l>=1&&r.w>=1));
    }
    return bins.length;
  }
  function stockPanels(p,widths,shares){
    const regions=[];
    widths.forEach((width,i)=>{
      const clearW=width-200,clearH=p.h-200,share=shares[i];
      if(!(clearW>0&&clearH>0&&share>0))return;
      if(p.mode==='fold') {
        for(const pos of ['top','bottom'])regions.push({i,pos,w:clearW,h:clearH*share/2});
      } else regions.push({i,pos:'side',w:clearW*share,h:clearH});
    });
    const vertical=p.orientation==='vertical';
    let best=null;
    if(!regions.length)return {count:0,regions:[],pieces:0,used:0,offcut:0,stockJoins:false};
    const selected=Number(p.panelWidth);
    const options=PANEL_WIDTHS.includes(selected)?[selected]:PANEL_WIDTHS;
    const split=(size,step)=>{
      // Each additional piece needs a 5 mm joint, not fictitious material.
      const n=units(size+PANEL_GAP,step+PANEL_GAP);
      const cuts=Array.from({length:n},(_,i)=>Math.min(step,size-i*(step+PANEL_GAP)));
      if(cuts.length>1&&cuts[cuts.length-1]<2*RIVET_INSET+1){
        const correction=(2*RIVET_INSET+1)-cuts[cuts.length-1];
        cuts[cuts.length-2]-=correction;
        cuts[cuts.length-1]+=correction;
      }
      return cuts;
    };
    for(const inches of options){
      const pieces=[],layout=[];
      let stockJoins=false;
      for(const r of regions){
        const main=vertical?r.h:r.w, across=vertical?r.w:r.h;
        const runs=split(main,Math.floor(STOCK_L)),courses=split(across,inches*25.4);
        if(runs.length>1)stockJoins=true;
        for(const l of runs)for(const w of courses)pieces.push({length:Math.ceil(l),span:Math.ceil(w)});
        const area=runs.reduce((a,b)=>a+b,0)*courses.reduce((a,b)=>a+b,0)/FT**2;
        layout.push({...r,runs,courses,main,across,area});
      }
      const used=layout.reduce((sum,r)=>sum+r.area,0);
      const count=Math.min(...[c=>c.length*c.span,c=>c.length,c=>c.span].flatMap(by=>[0,1].map(axis=>packCuts(pieces,by,axis))));
      if(!best||count<best.count||(count===best.count&&pieces.length<best.pieces)){
        best={count,regions:layout,pieces:pieces.length,used,offcut:Math.max(0,count*STOCK_PHYSICAL_SQFT-used),stockJoins,inches};
      }
    }
    return best;
  }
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
    const stock=stockPanels(p,widths,coverageByLeaf), coveredSqft=stock.used, count=stock.count;
    const opposite=p.orientation==='vertical'?'horizontal':'vertical';
    const alternate=stockPanels({...p,orientation:opposite},widths,coverageByLeaf).count;
    let totalSteel=0, estimatedSlideKg=0, supports=0;
    for(let i=0;i<widths.length;i++) {
      const width=widths[i], span=p.orientation==='vertical'?h-200:width-200;
      const length=p.orientation==='vertical'?width-200:h-200;
      const bars=Math.max(0,units(span,FT*1.5)-1);supports+=bars;
      // Nominal hollow sections plus existing 3 ft both-face handle allowance.
      const steel=hasWalls?(2*(width+h)*tubeKgM(100,50,ot)+bars*length*tubeKgM(25,25,it))/1000+7.5:null;
      if(steel!==null)totalSteel+=steel;
      if(mode==='combo'&&i===1&&steel!==null)estimatedSlideKg=steel+stock.regions.filter(r=>r.i===i).reduce((sum,r)=>sum+r.area,0)*SHEET_KG/STOCK_PHYSICAL_SQFT;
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
    return {a,coveredSqft,count,stock,alternate,opposite,purchasedKg,installedKg,sheetPrice,widths,coverageByLeaf,supports,
      totalSteel:hasWalls?totalSteel:null,steelAmount,projectedSlideWeight,wheelLoad,wheelSets,extraWheels,hardware,
      // Open decorative grille work, fitting, coatings, and GST excluded.
      subtotal:steelAmount===null||hardware.some(([,v])=>v===null)?null:sheetPrice+steelAmount+hardware.reduce((s,[,v])=>s+v,0)};
  }
  function drawing(p,q,motionEnabled=false) {
    const k=Math.min((p.mode==='combo'?470:570)/p.w,210/p.h), x=64,y=60, xEnd=x+p.w*k, bottom=y+p.h*k;
    const n=v=>+v.toFixed(3), rect=(a,b,c,d,fill,stroke='#242725',sw=1)=>'<rect x="'+n(a)+'" y="'+n(b)+'" width="'+n(Math.max(0,c))+'" height="'+n(Math.max(0,d))+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
    const line=(a,b,c,d,color,sw=1)=>'<path d="M'+n(a)+' '+n(b)+'L'+n(c)+' '+n(d)+'" fill="none" stroke="'+color+'" stroke-width="'+sw+'"/>';
    let left=0, shapes='', pivot=[], folds=[], sliders=[];
    const [l]=p.mode==='fold'?p.split.split(':').map(Number):[0];
    q.widths.forEach((width,i)=>{
      const sid='h'+i,a=x+left*k,b=width*k, h=p.h*k, j=100*k;
      const fx=a+j, fy=y+j, fw=b-2*j, fh=h-2*j;
      const fill='url(#hplwood)', share=q.coverageByLeaf[i];
      const panels=q.stock.regions.filter(r=>r.i===i);
      const trim=(x,y,w,h,layout)=>{
        if(!(w>0&&h>0&&layout))return '';
        let body='';
        const vertical=p.orientation==='vertical';
        let acrossAt=0;
        for(const course of layout.courses){
          let runAt=0;
          for(const run of layout.runs){
            const a=runAt/layout.main,b=acrossAt/layout.across;
            const runFrac=run/layout.main,courseFrac=course/layout.across;
            body+=vertical?rect(x+b*w,y+a*h,w*courseFrac,h*runFrac,fill,'none')
              :rect(x+a*w,y+b*h,w*runFrac,h*courseFrac,fill,'none');
            runAt+=run+PANEL_GAP;
          }
          acrossAt+=course+PANEL_GAP;
        }
        return body;
      };
      const recessed=motionEnabled&&(p.mode!=='combo'||i===0)&&fw>0&&fh>0;
      let s=rect(a,y,b,h,'#353936')+(recessed?'<g data-motion-infill="1">':'')+rect(fx,fy,fw,fh,'#eeeae1');
      if(p.mode==='fold') {
        const band=fh*share/2, cy=fy+fh/2, cx=fx+fw/2, half=Math.min(fw,fh-2*band)*.29;
        s+=trim(fx,fy,fw,band,panels.find(r=>r.pos==='top'))+trim(fx,fy+fh-band,fw,band,panels.find(r=>r.pos==='bottom'));
        if(half>0)s+=line(fx,cy,fx+fw,cy,'#333834',3)+rect(cx-half,cy-half,2*half,2*half,'none','#333834',3)+rect(cx-half*.52,cy-half*.52,half*1.04,half*1.04,'#eeeae1','#333834',3);
        folds.push([sid,left,left+width,i<l?'L':'R'].join(' '));
      } else {
        if(share<1){
          const exposed=fw*(1-share), c=Math.max(3,Math.min(28,Math.floor(exposed/5)));
          for(let t=1;t<c;t++)s+=line(fx+exposed*t/c,fy,fx+exposed*t/c,fy+fh,'#777a75',2.1);
        }
        const band=fw*share;
        if(band>0){
          const ax=fx+fw-band;
          s+=trim(ax,fy,band,fh,panels[0]);
        }
        if(p.mode==='swing'||i===0)pivot.push([sid,n(a),n(a+b),n(y),n(bottom),i?'R':'L'].join(' '));
        if(p.mode==='combo')sliders.push([sid,left,left+width,i?width:0,0].join(' '));
      }
      if(recessed)s+='</g>';
      const hx=i===0?a+b-j*2:a+j*2;
      s+=line(hx,y+h*.42,hx,y+h*.65,'#c2c8c1',2.8);
      const leaf='<g data-motion-part="'+sid+'"'+(recessed?' data-motion-aperture="' + [fx,fy,fx+fw,fy+fh].map(n).join(' ') + '" data-motion-depth="'+n(50*k)+'" data-motion-bounds="'+n(y)+' '+n(bottom)+'" data-motion-frame="'+'#353936'+'"':'')+'>'+s+'</g>';
      shapes+=motionEnabled&&p.mode==='combo'&&i?'<g clip-path="url(#wm-runoff)">'+leaf+'</g>':leaf;
      left+=width;
    });

 const jamb=(at,side,head,foot)=>{
  const pw=12,px=at+(side<0?-pw:0);
  const r=(xx,yy,w,h,fill)=>'<rect x="'+n(xx)+'" y="'+n(yy)+'" width="'+n(w)+'" height="'+n(h)+'" fill="'+fill+'"/>';
  let marks='';
  for(let yy=head+12;yy<foot;yy+=12)marks+=r(px,yy,pw,.5,'#a8a69f');
  return '<g data-wm-jamb="'+(side<0?'left':'right')+'" pointer-events="none">'+r(px,head,pw,foot-head,'#d2cfca')+r(px+(side<0?pw-2:0),head,2,foot-head,'#aaa8a0')+marks+'</g>';
 };
    const base=p.mode==='fold'?'fold':p.mode==='combo'?'gate':null;
    const meta=(base?' data-sliding-demo="'+[base,x,k,0,p.w,bottom].join(' ')+'"':'')+
      (folds.length?' data-fold-layout="'+folds.join('|')+'" data-fold-plan-y="'+(bottom+38)+'"':'')+
      (sliders.length?' data-motion-layout="'+sliders.join('|')+'"':'')+
      (pivot.length?' data-pivot-layout="'+pivot.join('|')+'" data-pivot-scale="'+k+' '+k+'" data-pivot-plan-y="'+(bottom+34)+'"':'');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 '+n(bottom+69)+'"'+meta+'><defs>'+(motionEnabled&&p.mode==='combo'?'<clipPath id="wm-runoff"><rect x="'+n(x)+'" y="'+n(y-4)+'" width="'+n(xEnd-x)+'" height="'+n(bottom-y+17)+'"/></clipPath>':'')+'<pattern id="hplwood" width="62" height="42" patternUnits="userSpaceOnUse"><rect width="62" height="42" fill="#aa734a"/><path d="M0 4Q19 0 37 5T62 7 M0 18Q22 23 43 17T62 19 M0 30Q21 27 40 33T62 35" stroke="#6e432f" opacity=".4" fill="none"/></pattern></defs>'+
      rect(0,0,720,bottom+69,'#f9f6ed','none')+shapes+ (motionEnabled?jamb(x,-1,y-4,bottom+2)+jamb(xEnd,1,y-4,bottom+2):'')+line(x,bottom+8,xEnd+(p.mode==='combo'?100:0),bottom+8,'#686d67',p.mode==='combo'?3:1)+
      '<text x="'+n((x+xEnd)/2)+'" y="'+n(bottom+61)+'" text-anchor="middle" font-size="15" fill="#41382f">'+p.w+' × '+p.h+' mm opening · illustrative</text></svg>';
  }
  function quoteItem(p,q,encode) {
    if(!q||!q.stock.count)return null;
    const mode=p.mode==='combo'?'Swing + sliding':p.mode==='fold'
      ?(p.foldMode==='overhead'?'Top-track folding-sliding':'Hinged bifold')+' · '+p.split.replace(':',' + '):'Double swing';
    const dims=n=>Number(n.toFixed(2)).toLocaleString('en-IN');
    const wall=n=>Number(n)>0?' × '+Number(n)+' mm wall':' · wall thickness to confirm';
    const rows=[
      ['Opening size',p.w+' × '+p.h+' mm'],['Opening type',mode],
      ['Leaf layout',q.widths.map(n=>dims(n)+' mm').join(' + ')],
      ['Frame material','Mild steel hollow sections'],
      ['Outer frame','100 × 50 mm'+wall(p.outer)],['Internal supports','25 × 25 mm'+wall(p.inner)],
      ['Cladding','Wood-finish HPL · '+p.orientation+' direction · '+q.stock.inches+' in nominal panel width · thickness to confirm'],
      ['HPL covered area (one face)',dims(q.coveredSqft)+' sq ft'],
      ['Estimated installed HPL weight',dims(q.installedKg)+' kg'],
      ['Estimated steel and handle weight',q.totalSteel===null?'Confirm wall thickness':dims(q.totalSteel)+' kg'],
      ...(p.mode==='combo'?[['Sliding leaf operating weight',q.wheelLoad===null?'Confirm steel and decorative grille weight':dims(q.wheelLoad)+' kg']]:[]),
      ['Price status','Price pending · final measured quote required']
    ];
    const path='/products/iron-gates/hpl-iron-gate';
    return {productKey:'hpl-iron-gate',productName:'HPL Iron Gate',category:'Iron Gates',pageUrl:path+'#gate-configurator',
      area:p.w+' × '+p.h+' mm',qty:1,exactAmount:0,amount:'Price pending',pricePending:true,
      details:rows.map(([label,value])=>({label,value})),
      gateEstimate:{drawing:encode(drawing(p,q,false)),photo:'',widthMm:p.w,heightMm:p.h,selection:{...p},pricePending:true}};
  }
  if(typeof module!=='undefined')module.exports={estimate,drawing,stockPanels,packCuts,quoteItem,SHEET_SQFT,PANEL_WIDTHS};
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
    '<label>HPL panel width<select name="panelWidth"><option value="auto">Auto · fewer sheets</option>'+PANEL_WIDTHS.map(n=>'<option value="'+n+'">'+n+' in</option>').join('')+'</select></label>'+
    '<label>HPL sheet direction<select name="orientation"><option value="horizontal">Horizontal</option><option value="vertical">Vertical</option></select></label>'+
    '<label>100 × 50 wall (mm)<input name="outer" type="number" min="1" max="6" step="0.1" placeholder="Confirm on quote"></label>'+
    '<label>25 × 25 wall (mm)<input name="inner" type="number" min="1" max="4" step="0.1" placeholder="Confirm on quote"></label>'+
    '<label>Steel fabrication rate (₹/kg)<input name="rate" type="number" min="1" max="10000" step="0.01" placeholder="Enter verified rate"></label>'+
    '<label>Extra sliding grille weight (kg)<input name="grilleKg" type="number" min="0" max="2000" step="0.01" placeholder="Confirm gate weight"></label></form>'+
    '<img alt="HPL iron gate operation preview" style="width:100%;height:auto;max-height:440px;object-fit:contain"><p role="status"></p><dl aria-label="Gate budget breakdown"></dl>'+
    '<p>Budget only. On-site hardware and fit must be confirmed. Decorative grille, coating, site fitting, freight, GST and civil work are excluded; Each started stock sheet is billed in full. The planner tries cuts with the same grain direction and reuses offcuts within this gate. Final cutting and fixing must be verified.</p>'+
    '<div style="display:flex;flex-wrap:wrap;gap:.7rem;margin-block:1rem"><button type="button" data-hpl-add disabled style="min-height:44px">Add to Estimate</button><button type="button" data-hpl-view style="min-height:44px">View Estimate &amp; PDF</button></div><p role="status" data-hpl-quote-status aria-live="polite"></p>'+
    '<a href="/contact?product=hpl-iron-gate" data-hpl-enquiry>Request a measured gate quotation</a>';
  const form=root.querySelector('form'), img=root.querySelector('img'), list=root.querySelector('dl'), status=root.querySelector('[role="status"]');
  for(const el of form.elements)el.style.cssText='display:block;width:100%;max-width:100%;min-width:0;min-height:44px;box-sizing:border-box;font-size:16px';
  const money=n=>n===null?'Confirm on quote':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(n);
  const measure=n=>n===null?'Confirm on quote':Number(n.toFixed(2)).toLocaleString('en-IN');
  const add=root.querySelector('[data-hpl-add]'), view=root.querySelector('[data-hpl-view]'), quoteStatus=root.querySelector('[data-hpl-quote-status]');
  let previous='swing', current=null;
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
    current=q&&q.stock.count?{p,q}:null;
    add.disabled=!current;
    if(!q||!q.stock.count){list.replaceChildren();img.hidden=true;env.WoodenMaxOpening?.mount(img,null);status.textContent='Check your dimensions, leaf widths and HPL coverage.';return;}
    const svg=drawing(p,q,true);img.hidden=false;img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    env.WoodenMaxOpening?.mount(img,svg);
    status.textContent=q.subtotal===null?'HPL and available hardware below. Confirm the missing inputs to show a partial budget.':'Partial budget below, before GST and exclusions.';
    const rows=[['Gate opening area',measure(q.a)+' sq ft'],['HPL covered area · one face',measure(q.coveredSqft)+' sq ft'],
      ['Stock size used for cut planning','8 ft × 3 ft 4 in'],['Full HPL sheets',q.count+' × '+SHEET_SQFT+' sq ft billed @ ₹'+SHEET_RATE+'/sq ft'],
      ['HPL sheet cost',money(q.sheetPrice)],
      ...(q.alternate<q.count?[['Lower-waste option',q.opposite+' grain needs '+q.alternate+' full '+(q.alternate===1?'sheet':'sheets')+' if the other direction suits your design.']]:[]),
      ['Chosen nominal panel width',q.stock.inches+' in · end cuts trimmed to fit'],
      ['Joints and fixings','5 mm clear gap between HPL pieces. Matching-colour rivets 25 mm in from the edges, only where MS backing is present.'],
      ['25 × 25 mm support direction',p.orientation==='vertical'?'Horizontal, across vertical HPL':'Vertical, behind horizontal HPL'],['Planned HPL pieces',q.stock.pieces+' pcs · '+measure(q.stock.offcut)+' sq ft remaining stock'],
      ...(q.stock.stockJoins?[['Long panels','Additional sheet joints shown. Confirm support and seam positions before manufacture.']]:[]),
      ['Purchased HPL weight, including offcuts',measure(q.purchasedKg)+' kg'],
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
  add.addEventListener('click',()=>{
    if(!current)return;
    const store=env.WoodenMaxQuoteStore;
    if(!store?.add){quoteStatus.textContent='Estimate is unavailable. Reload and try again.';return;}
    try {
      const item=quoteItem(current.p,current.q,svg=>'data:image/svg+xml;base64,'+env.btoa(unescape(encodeURIComponent(svg))));
      store.add(item);
      quoteStatus.textContent='HPL gate added. Price is pending. Open View Estimate & PDF to download.';
      add.disabled=true;
    } catch (_) {
      quoteStatus.textContent='Could not save the gate. Your configuration is unchanged.';
    }
  });
  view.addEventListener('click',()=>{
    if(env.WoodenMaxQuote?.openCart)env.WoodenMaxQuote.openCart();
    else quoteStatus.textContent='Estimate viewer is unavailable. Reload and try again.';
  });
  form.addEventListener('input',render);form.addEventListener('submit',e=>e.preventDefault());
  render();
})(typeof window==='object'?window:globalThis);
