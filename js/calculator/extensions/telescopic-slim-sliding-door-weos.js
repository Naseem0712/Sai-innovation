/* WoodenMax's 16 x 45 mm telescopic calculator. Sell prices and layouts are computed by CutList. */
(() => {
  'use strict';
  if (typeof PriceCalculatorBase !== 'function' || typeof createExtensionInitCalculator !== 'function') return;
  const base = 'https://weos.allukraft.com/api/public/woodenmax/';
  const byId = id => document.getElementById(id);
  const text = (id, value) => { const el=byId(id); if(el) el.textContent=value; };
  const decimals = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
  const currency = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0});
  const motionMs = 820;
  const validId = /^[a-zA-Z0-9_+-]{1,48}$/;
  const formatOptions = (id, values, preferred) => {
    const field=byId(id);
    if (!field || !Array.isArray(values) || !values.length) throw new Error('Invalid options');
    const last=field.value;
    const opts=values.map(r => {
      const x=typeof r==='string' ? {id:r,label:r} : r;
      if (!x || !validId.test(x.id) || typeof x.label!=='string' || !x.label || x.label.length>100)
        throw new Error('Invalid option');
      return new Option(x.label,x.id);
    });
    field.replaceChildren(...opts);
    field.value=[last,preferred].find(v=>opts.some(o=>o.value===v))||opts[0].value;
    field.disabled=false;
  };
  const assign = (el,key,val) => { if(el) el[key]=val; };
  class Telescopic extends PriceCalculatorBase {
    constructor(...args) {
      super(...args);
      this.generation=0;
      this.loadOptions();
    }
    setupEventListeners() {
      const container=byId(this.containerId);
      ['input','change'].forEach(event=>container?.addEventListener(event,e=>{if(e.isTrusted&&e.target.closest('input:not([id^=calc-user]),select:not([id^=calc-user])'))this.touched=true;},true));
      super.setupEventListeners();
      for (const id of ['calc-panel-config','calc-glass','calc-color','calc-stack-side','calc-service-area'])
        byId(id)?.addEventListener('change',() => this.calculate());
      byId('calc-number')?.addEventListener('input',() => this.calculate());
      byId('wm-telescopic-retry')?.addEventListener('click',() => this.optionsReady?this.calculate(true):this.loadOptions());
      byId('wm-telescopic-motion')?.addEventListener('click',()=>this.move(!this.slideOpen));
    }
    async loadOptions(){
      if(this.loadingOptions) return;
      this.loadingOptions=true;
      assign(byId('wm-telescopic-retry'),'hidden',true);
      try {
        const r=await fetch(base+'telescopic-options',{credentials:'omit',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
        if(!r.ok) throw new Error('Options offline');
        const d=await r.json();
        formatOptions('calc-panel-config',d.configurations,byId(this.containerId)?.dataset.defaultConfiguration||'1+2');
        formatOptions('calc-glass',d.glasses,'8mm_toughened');
        formatOptions('calc-color',d.finishes,'matt_black');
        formatOptions('calc-service-area',d.serviceAreas,'hyderabad');
        this.optionsReady=true;
        this.calculate();
      } catch {
        text('wm-telescopic-status','Calculator options are temporarily unavailable. Try again or ask for a measured quote.');
        assign(byId('wm-telescopic-retry'),'hidden',false);
      } finally {this.loadingOptions=false;}
    }
    getSelection(){
      const v=id=>byId(id)?.value||'';
      const unit=v('calc-unit')||'ft';
      const length=id=>{
        const raw=v(id).trim();
        if (unit!=='ft-in' && !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return 0;
        const feet=unit==='ft-in'?this.parseFeetInches(raw):this.convertLengthToFeet(Number(raw),unit);
        return Number((feet*304.8).toFixed(2));
      };
      const selection={width:length('calc-width'),height:length('calc-height'),configuration:v('calc-panel-config'),glass:v('calc-glass'),finish:v('calc-color'),qty:Number(v('calc-number')),stackSide:v('calc-panel-config')==='2+2'?'right':(v('calc-stack-side')||'right'),serviceArea:v('calc-service-area')};
      if(!(selection.width>0&&selection.height>0&&Number.isInteger(selection.qty)&&selection.qty>=1&&selection.qty<=20&&[selection.configuration,selection.glass,selection.finish,selection.serviceArea].every(v=>validId.test(v))))return null;
      return selection;
    }
    clearResult(){
      this.motionListener?.abort(); clearTimeout(this.settleTimer);
      this.current=null; this.lastCalculatedAmounts=null; this.slideOpen=false; this.slideSvg=null;
      assign(byId('wm-telescopic-motion'),'disabled',false);
      assign(byId('wm-telescopic-motion'),'hidden',true);
      text('wm-telescopic-motion','Open panels');
      text('wm-telescopic-motion-status','');
      byId('wm-telescopic-motion')?.setAttribute('aria-pressed','false');
      text('calc-result-per-window','—'); text('calc-result-total','—');
      text('wm-telescopic-spec',''); text('wm-telescopic-weight','');
      const priceForm=byId('calc-user-form');
      assign(priceForm?.querySelector('[type=submit]'),'disabled',true);
      const fig=byId('wm-telescopic-preview');
      if(fig){fig.hidden=true; fig.querySelector('img')?.removeAttribute('src');}
      if(this.drawing){URL.revokeObjectURL(this.drawing); this.drawing=null;}
    }
    calculate(force=false){
      if(!this.optionsReady) return;
      const s=this.getSelection(), key=s?JSON.stringify(s):null;
      if(!force&&key&&(key===this.pendingKey||key===this.current?.key))return;
      this.pendingKey=key;
      const generation=++this.generation;
      clearTimeout(this.waiting);
      this.request?.abort();
      this.clearResult();
      assign(byId('wm-telescopic-retry'),'hidden',true);
      assign(byId('wm-telescopic-stack-group'),'hidden',byId('calc-panel-config')?.value==='2+2');
      if(!s){text('wm-telescopic-status','Enter the finished opening width, height and quantity.');return;}
      text('wm-telescopic-status','Checking layout and budget…');
      this.waiting=setTimeout(()=>this.preview(s,generation),260);
    }
    async preview(s,generation){
      const ctl=new AbortController(); this.request=ctl;
      const timer=setTimeout(()=>ctl.abort(),14000);
      try{
        const r=await fetch(base+'telescopic-preview',{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(s),signal:ctl.signal});
        if(r.status===422){
          if(this.generation===generation)text('wm-telescopic-status','This opening or selection needs a measured quote. Try another stock layout or size.');
          return;
        }
        if(!r.ok) throw new Error('No preview');
        const d=await r.json();
        if(this.generation!==generation)return;
        const amount=d.priceBeforeGst;
        if(d.status!=='budget'||d.configuration!==s.configuration||d.finish!==s.finish||d.glass!==s.glass||d.widthMm!==s.width||d.heightMm!==s.height||d.quantity!==s.qty||d.serviceArea!==s.serviceArea||d.serviceScope!==(s.serviceArea==='hyderabad'?'supply_and_installation':'supply_only')||amount?.currency!=='INR'||!Number.isFinite(amount.unitPrice)||!Number.isFinite(amount.lineTotal)||amount.unitPrice<=0||Math.abs(amount.unitPrice*s.qty-amount.lineTotal)>0.01*s.qty+0.01) throw new Error('Wrong selection');
        this.current={s,d,key:JSON.stringify(s)}; this.lastCalculatedAmounts={perWindowCost:amount.unitPrice,subtotal:amount.lineTotal};
        text('calc-result-per-window',currency.format(amount.unitPrice));
        text('calc-result-total',currency.format(amount.lineTotal));
        if(Number.isFinite(d.areaSqft)&&d.areaSqft>0){
          const totalArea=Number.isFinite(d.totalAreaSqft)?d.totalAreaSqft:d.areaSqft*s.qty;
          text('calc-area-display',decimals.format(d.areaSqft)+' sq ft per opening · '+decimals.format(totalArea)+' sq ft total');
        }
        if(Number.isFinite(d.unitWeightKg)&&Number.isFinite(d.totalWeightKg)&&d.unitWeightKg>0&&d.totalWeightKg>0){
          text('wm-telescopic-weight','Estimated weight: '+decimals.format(d.unitWeightKg)+' kg per opening · '+decimals.format(d.totalWeightKg)+' kg total');
        }else{text('wm-telescopic-weight','Weight needs confirmation for this configuration.');}
        text('wm-telescopic-status',s.serviceArea==='hyderabad'?'Indicative supply and installation estimate for Hyderabad, before GST. Site preparation and final measurements are confirmed separately.':'Indicative supply-only estimate outside Hyderabad, before GST. Delivery is confirmed separately; installation is not included.');
        const spec=[];
        if(Number.isInteger(d.trackCount)&&d.trackCount>0)spec.push(d.trackCount+' tracks');
        if(Number.isFinite(d.fixingDepthMm)&&d.fixingDepthMm>0)spec.push(d.fixingDepthMm+' mm fixing depth');
        if(typeof d.fixingNote==='string'&&d.fixingNote.length<=500)spec.push(d.fixingNote);
        text('wm-telescopic-spec',spec.join(' · '));
        assign(byId('calc-user-form')?.querySelector('[type=submit]'),'disabled',false);
        const f=byId('wm-telescopic-preview');
        const svg=d.svg;
        if(f&&typeof svg==='string'&&svg.length<=200000&&/^\s*<svg[\s>]/.test(svg)&&!/<(?:script|foreignObject|iframe|image|use)\b|\son[a-z]+\s*=|\b(?:href|xlink:href)\s*=/i.test(svg)){
          this.slideSvg=this.tint(svg,s.finish);
          this.showDrawing(this.slideSvg);
          const image=f.querySelector('img');
          image.alt=s.configuration+' telescopic partition – '+s.width+' by '+s.height+' mm';
          f.hidden=false;
          const nodes=this.panelNodes(new DOMParser().parseFromString(svg,'image/svg+xml'));
          assign(byId('wm-telescopic-motion'),'hidden',!nodes.length);
        }
        if(this.touched&&typeof trackCalculatorCalculation==='function')trackCalculatorCalculation(amount.lineTotal,Number(d.areaSqft)||0,{layout:s.configuration,glass:s.glass,finish:s.finish},this.productId,JSON.stringify(s));
      }catch{
        if(this.generation!==generation)return;
        text('wm-telescopic-status','The live estimate could not load. Try again or request a measured quote.');
        assign(byId('wm-telescopic-retry'),'hidden',false);
      }finally{clearTimeout(timer);if(this.generation===generation)this.pendingKey=null;}
    }
    tint(svg,finish){
      const colours={matt_black:'#2c2d2e',brush_gold:'#ad9159',rose_gold:'#b5796e'};
      const coat=colours[finish];
      if(!coat)return svg;
      const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
      for(const p of doc.querySelectorAll('[data-profile-coat], [data-collar-angle]'))p.setAttribute('fill',coat);
      return new XMLSerializer().serializeToString(doc.documentElement);
    }
    showDrawing(svg){
      if(this.drawing) URL.revokeObjectURL(this.drawing);
      this.drawing=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
      const image=byId('wm-telescopic-preview')?.querySelector('img');
      if(image)image.src=this.drawing;
    }
    panelNodes(doc){
      const leaves=[...doc.querySelectorAll('g[data-partition-panel][data-draft-panel]')].map(node=>({
        node, ordinal:Number(node.getAttribute('data-partition-panel')),
        x:Number(node.getAttribute('data-draft-panel').trim().split(/\s+/)[0]),
        width:Number(node.querySelector(':scope > rect[data-profile-coat]')?.getAttribute('width')),
        fixed:node.getAttribute('data-role')==='fixed'
      }));
      if(!leaves.length||!leaves.every(x=>Number.isFinite(x.x)&&Number.isFinite(x.width)&&x.width>0&&Number.isInteger(x.ordinal)&&x.ordinal>0))return [];
      const fixed=leaves.filter(x=>x.fixed);
      if(!fixed.length||!leaves.some(x=>!x.fixed))return [];
      return leaves.map(x=>({...x, delta:x.fixed?0:fixed.reduce((a,b)=>Math.abs(b.x-x.x)<Math.abs(a.x-x.x)?b:a).x-x.x}));
    }
    clearOpening(doc,panels,s){
      const frame=doc.documentElement.getAttribute('data-draft-frame')?.trim().split(/\s+/).map(Number);
      if(!frame||frame.length<3||frame.some(x=>!Number.isFinite(x))||frame[2]<=0)return null;
      const [lo,floor,scale]=frame, hi=lo+s.width*scale;
      // Open position: all moving leaves overlap their fixed bank. Measure the actual
      // unoccupied span inside the finished opening, not summed sash nominal widths.
      const intervals=panels.map(p=>[Math.max(lo,p.x+p.delta),Math.min(hi,p.x+p.delta+p.width)])
        .filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
      let last=lo, gaps=[];
      for(const [a,b] of intervals){if(a>last)gaps.push([last,a]);last=Math.max(last,b);}
      if(last<hi)gaps.push([last,hi]);
      const largest=gaps.sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]))[0];
      if(!largest)return null;
      const [a,b]=largest, mm=(b-a)/scale;
      const side=s.configuration==='2+2'?'Centre':s.stackSide==='right'?'Left':'Right';
      return {a,b,y:floor-s.height*scale*.38,mm,percent:mm/s.width*100,side};
    }
    addClearDimension(doc,measure,animate){
      const ns='http://www.w3.org/2000/svg';
      const add=(tag,attrs,parent)=>{const e=doc.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,String(v)));parent.append(e);return e;};
      const {a,b,y,mm,percent}=measure, colour='#0b3d7a', tick=5;
      const g=add('g',{'data-clear-opening':'1'},doc.documentElement);
      if(animate){
        g.setAttribute('visibility','hidden');
        add('set',{attributeName:'visibility',to:'visible',begin:motionMs+'ms',fill:'freeze'},g);
      }
      add('line',{x1:a,y1:y,x2:b,y2:y,stroke:colour,'stroke-width':1.15},g);
      for(const x of [a,b])add('line',{x1:x,y1:y-tick,x2:x,y2:y+tick,stroke:colour,'stroke-width':1.15},g);
      const label=add('text',{x:(a+b)/2,y:y-6,'text-anchor':'middle','font-size':10,fill:colour,stroke:'#fff','stroke-width':2.3,'paint-order':'stroke','font-weight':700},g);
      label.textContent=Math.round(mm)+' mm · '+percent.toFixed(1)+'% clear';
    }
    move(open){
      const control=byId('wm-telescopic-motion');
      if(!this.slideSvg||!this.current||control?.disabled)return;
      const doc=new DOMParser().parseFromString(this.slideSvg,'image/svg+xml'), panels=this.panelNodes(doc);
      if(!panels.length)return;
      const rollers=[...doc.querySelectorAll('g[data-top-hardware]')];
      const plan=[...doc.querySelectorAll('g[data-partition-plan] > rect')];
      const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let rollerIndex=0;
      const shift=(el,delta)=>{
        if(!el||!delta)return;
        if(reduce){
          if(open)el.setAttribute('transform','translate('+delta.toFixed(3)+' 0)');
          return;
        }
        const a=doc.createElementNS('http://www.w3.org/2000/svg','animateTransform');
        const start=open?0:delta, end=open?delta:0;
        // Travel promptly, then slow down for the last part of the stroke.
        const soft=start+(end-start)*.88;
        const values=[start,soft,end].map(x=>x.toFixed(3)+' 0').join(';');
        for(const [name,value] of Object.entries({attributeName:'transform',type:'translate',values,dur:motionMs+'ms',begin:'0s',fill:'freeze',calcMode:'spline',keyTimes:'0;.66;1',keySplines:'.25 .05 .68 .79; .24 .46 .62 1'}))a.setAttribute(name,value);
        el.append(a);
      };
      for(const x of panels){
        if(x.fixed)continue;
        shift(x.node,x.delta);
        shift(rollers[rollerIndex++],x.delta);
        shift(plan[x.ordinal-1],x.delta);
      }
      const measure=open?this.clearOpening(doc,panels,this.current.s):null;
      if(measure)this.addClearDimension(doc,measure,!reduce);
      const image=byId('wm-telescopic-preview')?.querySelector('img');
      if(!image||!control)return;
      this.motionListener?.abort();
      clearTimeout(this.settleTimer);
      const motion=new AbortController();
      this.motionListener=motion;
      control.disabled=true;
      text('wm-telescopic-motion-status',open?'Opening panels…':'Closing panels…');
      const done=()=>{
        if(motion.signal.aborted)return;
        this.slideOpen=open;
        control.disabled=false;
        text('wm-telescopic-motion',open?'Close panels':'Open panels');
        control.setAttribute('aria-pressed',String(open));
        text('wm-telescopic-motion-status',measure?
          measure.side+' clear opening: '+decimals.format(Math.round(measure.mm))+' mm ('+measure.percent.toFixed(1)+'% of opening width).':
          open?'Open position: sliding leaves stack beside the fixed panels.':'Closed position: the glass spans the opening.');
        if(document.visibilityState==='visible'&&window.matchMedia('(pointer: coarse)').matches&&typeof navigator.vibrate==='function'){
          try{navigator.vibrate(12);}catch{}
        }
      };
      image.addEventListener('load',()=>{this.settleTimer=setTimeout(done,reduce?0:motionMs);},{once:true,signal:motion.signal});
      image.addEventListener('error',()=>{control.disabled=false;text('wm-telescopic-motion-status','Movement preview could not load. Try again.');},{once:true,signal:motion.signal});
      this.showDrawing(new XMLSerializer().serializeToString(doc.documentElement));
    }
    getCalculatorSelections(){
      const current=this.current;
      if(!current)return {};
      const s=current.s, label=id=>byId(id)?.selectedOptions[0]?.textContent||'';
      return {width:s.width,height:s.height,unit:'mm',numberOfWindows:s.qty,panelConfig:s.configuration,profile:'16 × 45 mm',glass:label('calc-glass'),color:label('calc-color'),scope:s.serviceArea==='hyderabad'?'Hyderabad · supply and installation · before GST':'Outside Hyderabad · supply only · before GST'};
    }
    submitUserDetails(userDetails){
      if(this.isSubmittingEmail||!this.current||JSON.stringify(this.getSelection())!==JSON.stringify(this.current.s))return;
      const d=this.current.d, s=this.getCalculatorSelections(), p=d.priceBeforeGst;
      this.isSubmittingEmail=true;
      const lines=['Telescopic partition quote request',...Object.entries(s).map(([k,v])=>k+': '+v),'Estimate (before GST): '+currency.format(p.lineTotal)];
      try{this.submitEmailForm(lines.join('\n'),userDetails,s,{perWindow:p.unitPrice,total:p.lineTotal});}
      catch{this.isSubmittingEmail=false;}
      setTimeout(()=>{this.isSubmittingEmail=false;},10000);
    }
  }
  createExtensionInitCalculator('telescopic-slim-sliding-door',Telescopic,'TelescopicSlimSlidingDoor');
})();
