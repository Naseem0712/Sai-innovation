/* WoodenMax's 16 x 45 mm telescopic calculator. Sell prices and layouts are computed by CutList. */
(() => {
  'use strict';
  if (typeof PriceCalculatorBase !== 'function' || typeof createExtensionInitCalculator !== 'function') return;
  const base = 'https://weos.allukraft.com/api/public/woodenmax/';
  const byId = id => document.getElementById(id);
  const text = (id, value) => { const el=byId(id); if(el) el.textContent=value; };
  const decimals = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
  const currency = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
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
      const container=byId(this.containerId);
      for (const [id,key] of [['calc-width','defaultWidth'],['calc-height','defaultHeight']]) {
        const initial=container?.dataset[key];
        if(initial&&/^\d{3,4}$/.test(initial)) assign(byId(id),'value',initial);
      }
      if (container) container.telescopicEstimate=()=>this.savedEstimate();
      document.addEventListener('wm-telescopic-edit',e=>this.restoreSelection(e.detail));
      this.loadOptions();
    }
    setupEventListeners() {
      const container=byId(this.containerId);
      ['input','change'].forEach(event=>container?.addEventListener(event,e=>{if(e.isTrusted&&e.target.closest('input:not([id^=calc-user]),select:not([id^=calc-user])'))this.touched=true;},true));
      super.setupEventListeners();
      for (const id of ['calc-panel-config','calc-glass','calc-color','calc-stack-side','calc-service-area'])
        byId(id)?.addEventListener('change',() => this.calculate());
      byId('calc-design-preset')?.addEventListener('change',()=>{
        this.refreshGlassOptions();
        this.calculate();
      });
      byId('wm-telescopic-print')?.addEventListener('click',()=>this.printDesign());
      byId('calc-number')?.addEventListener('input',() => this.calculate());
      byId('wm-telescopic-retry')?.addEventListener('click',() => this.optionsReady?this.calculate(true):this.loadOptions());
      byId('wm-telescopic-preview')?.querySelector('.wm-telescopic-drawing')?.addEventListener('click',()=>this.move(!this.slideOpen));
    }
    async loadOptions(){
      if(this.loadingOptions) return;
      this.loadingOptions=true;
      assign(byId('wm-telescopic-retry'),'hidden',true);
      try {
        const r=await fetch(base+'telescopic-options',{credentials:'omit',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
        if(!r.ok) throw new Error('Options offline');
        const d=await r.json();
        this.autoLayout=Boolean(d.layoutSizing);
        const layoutOptions=this.autoLayout
          ? [{id:'auto',label:'Auto by width'},...d.configurations.filter(x=>x.id!=='auto').map(x=>({...x,label:x.id==='2+2'?'2+2 · Centre opening':x.id+' · 1 fixed, '+x.id.split('+')[1]+' sliding'}))]
          : d.configurations;
        formatOptions('calc-panel-config',layoutOptions,byId(this.containerId)?.dataset.defaultConfiguration||(this.autoLayout?'auto':'1+2'));
        this.optionData=d;
        formatOptions('calc-design-preset',d.designPresets,byId(this.containerId)?.dataset.defaultDesign||'plain');
        this.refreshGlassOptions();
        formatOptions('calc-color',d.finishes,'brush_gold');
        formatOptions('calc-service-area',d.serviceAreas,'hyderabad');
        this.optionsReady=true;
        const store=window.WoodenMaxQuoteStore;
        const editing=store?.get?.(store?.getEditing?.());
        if(editing?.telescopicEstimate && new URL(editing.pageUrl,location.href).pathname===location.pathname)
          this.restoreSelection(editing.telescopicEstimate.selection);
        this.calculate();
      } catch {
        assign(byId('wm-telescopic-preview'),'hidden',true);
        text('wm-telescopic-status','Calculator options are temporarily unavailable. Try again or ask for a measured quote.');
        assign(byId('wm-telescopic-retry'),'hidden',false);
      } finally {this.loadingOptions=false;}
    }
    restoreSelection(s){
      if(!this.optionsReady||!s)return;
      const set=(id,value)=>{const node=byId(id);if(node)node.value=String(value);};
      set('calc-unit','mm'); set('calc-width',s.width); set('calc-height',s.height);
      set('calc-panel-config',s.configuration);
      set('calc-design-preset',s.designPreset||'plain');
      this.refreshGlassOptions();
      set('calc-glass',s.glass); set('calc-color',s.finish); set('calc-number',s.qty); set('calc-stack-side',s.stackSide);
      set('calc-service-area',s.serviceArea==='outside_hyderabad'?'outside_telangana':s.serviceArea);
      this.calculate();
    }
    refreshGlassOptions(){
      const d=this.optionData;
      if(!d)return;
      const preset=d.designPresets.find(x=>x.id===byId('calc-design-preset')?.value);
      const glasses=d.glasses.filter(x=>preset?.allowedGlasses?.includes(x.id));
      formatOptions('calc-glass',glasses,'fluted_8_clear');
      // The mixed preset determines both pane types, rather than pretending
      // this selector can change the already specified alternating pattern.
      byId('calc-glass').disabled=preset?.id==='mixed-fluted';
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
      const selection={width:length('calc-width'),height:length('calc-height'),configuration:v('calc-panel-config'),glass:v('calc-glass'),finish:v('calc-color'),qty:Number(v('calc-number')),stackSide:v('calc-panel-config')==='2+2'?'right':(v('calc-stack-side')||'right'),serviceArea:v('calc-service-area'),designPreset:v('calc-design-preset')};
      if(!(selection.width>0&&selection.height>0&&Number.isInteger(selection.qty)&&selection.qty>=1&&selection.qty<=20&&[selection.configuration,selection.glass,selection.finish,selection.serviceArea,selection.designPreset].every(v=>validId.test(v))))return null;
      return selection;
    }
    clearResult(){
      this.motionListener?.abort(); clearTimeout(this.settleTimer);
      this.current=null; this.lastCalculatedAmounts=null; this.slideOpen=false; this.slideSvg=null;
      text('wm-telescopic-auto-layout','');
      text('wm-telescopic-region-note','');
      text('calc-area-display','');
      assign(byId('wm-telescopic-unit-price'),'hidden',true);
      assign(byId('wm-telescopic-measured-quote'),'hidden',true);
      assign(byId('wm-telescopic-motion'),'disabled',false);
      assign(byId('wm-telescopic-motion'),'hidden',true);
      this.setMotionControl(false);
      assign(byId('wm-telescopic-print'),'hidden',true);
      assign(byId('wm-telescopic-site-notes'),'hidden',true);
      text('wm-telescopic-supply','—'); text('wm-telescopic-fitting','—');
      text('wm-telescopic-motion-status','');
      byId('wm-telescopic-motion')?.setAttribute('aria-pressed','false');
      text('calc-result-per-window','—'); text('calc-result-total','—');
      text('wm-telescopic-spec',''); text('wm-telescopic-weight','');
      const priceForm=byId('calc-user-form');
      assign(priceForm?.querySelector('[type=submit]'),'disabled',true);
      const fig=byId('wm-telescopic-preview');
      if(fig){fig.hidden=false; fig.classList.remove('has-preview'); fig.querySelector('img')?.removeAttribute('src');}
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
          if(this.generation===generation){
            const max=Number(this.optionData?.limits?.widthMaxMm);
            const overPreview=max>0&&s.width>max;
            const tooWide=s.configuration==='1+1'&&s.width>1828.8;
            const message=overPreview
              ? 'This calculator previews openings up to '+decimals.format(max)+' mm. Ask for a measured quote for wider openings.'
              : tooWide ? '1+1 is limited to 6 ft. Select Auto or another layout.'
              : 'This opening or selection needs a measured quote. Try Auto or a different size.';
            text('wm-telescopic-status',message);
            assign(byId('wm-telescopic-preview'),'hidden',true);
            assign(byId('wm-telescopic-measured-quote'),'hidden',false);
          }
          return;
        }
        if(!r.ok) throw new Error('No preview');
        const d=await r.json();
        if(this.generation!==generation)return;
        const amount=d.priceBeforeGst;
        const designOnly=d.status==='measured_quote';
        if((!designOnly&&d.status!=='budget')||d.designPreset!==s.designPreset||(s.configuration==='auto'?!/^1\+[1-5]$/.test(d.configuration):d.configuration!==s.configuration)||d.finish!==s.finish||d.glass!==s.glass||d.widthMm!==s.width||d.heightMm!==s.height||d.quantity!==s.qty||d.serviceArea!==s.serviceArea||(!designOnly&&d.serviceScope!==(s.serviceArea==='outside_telangana'?'supply_only':'supply_and_installation'))||d.stackSide!==s.stackSide) throw new Error('Wrong selection');
        if (designOnly && (amount!=null||d.trackVerified!==false||d.requiredTrackSpanMm!==s.width||!d.fabrication?.panels?.length)) throw new Error('Wrong design preview');
        if (!designOnly&&(amount?.currency!=='INR'||!Number.isFinite(amount.unitPrice)||!Number.isFinite(amount.lineTotal)||amount.unitPrice<=0||Math.abs(amount.unitPrice*s.qty-amount.lineTotal)>0.01*s.qty+0.01)) throw new Error('Wrong amount');
        if (!designOnly&&(![d.supplyAmount,d.fittingAmount,d.fittingPerSet].every(Number.isFinite) ||
            Math.abs(d.supplyAmount+d.fittingAmount-amount.lineTotal)>.02 ||
            Math.abs(d.fittingPerSet*s.qty-d.fittingAmount)>.02)) throw new Error('Wrong breakdown');
        const resolved={...s,configuration:d.configuration};
        this.current={s,resolved,d,key:JSON.stringify(s)};
        const widths=(d.fabrication?.panels||[]).map(p=>p.widthMm).filter(x=>Number.isFinite(x)&&x>0);
        const panelWidth=widths.length?Math.max(...widths):null;
        const prefix=s.configuration==='auto'?'Auto selected ':'Selected ';
        text('wm-telescopic-auto-layout',prefix+d.configuration+(panelWidth?' · '+decimals.format(panelWidth/304.8)+' ft ('+decimals.format(panelWidth)+' mm) per panel':'')+(d.configuration==='2+2'?' · centre opening':'')+(d.layoutDecision?.wideFallback?' · wide-panel layout':'')+'.');
        this.lastCalculatedAmounts=designOnly?null:{perWindowCost:amount.unitPrice,subtotal:amount.lineTotal};
        text('calc-result-per-window',designOnly?'By quote':currency.format(amount.unitPrice));
        text('calc-result-total',designOnly?'By quote':currency.format(amount.lineTotal));
        if(Number.isFinite(d.areaSqft)&&d.areaSqft>0){
          const totalArea=Number.isFinite(d.totalAreaSqft)?d.totalAreaSqft:d.areaSqft*s.qty;
          text('calc-area-display',decimals.format(d.areaSqft)+' sq ft per opening · '+decimals.format(totalArea)+' sq ft total');
        }
        if(Number.isFinite(d.unitWeightKg)&&Number.isFinite(d.totalWeightKg)&&d.unitWeightKg>0&&d.totalWeightKg>0){
          text('wm-telescopic-weight','Estimated weight: '+decimals.format(d.unitWeightKg)+' kg per opening · '+decimals.format(d.totalWeightKg)+' kg total');
        }else{text('wm-telescopic-weight','Weight needs confirmation for this configuration.');}
        text('wm-telescopic-status',designOnly?'Design ready. Track and fitting need confirmation before pricing.':'');
        text('wm-telescopic-region-note',designOnly?'Planning drawing only. Confirm track specification and installation separately.':this.serviceNote(s.serviceArea));
        assign(byId('wm-telescopic-measured-quote'),'hidden',!designOnly);
        assign(byId('wm-telescopic-unit-price'),'hidden',designOnly||s.qty<2);
        text('wm-telescopic-supply',designOnly?'By quote':currency.format(d.supplyAmount));
        text('wm-telescopic-fitting',designOnly?'To confirm':d.fittingAmount>0?currency.format(d.fittingAmount)+' ('+currency.format(d.fittingPerSet)+'/set)':'Not included');
        const spec=[];
        if(Number.isInteger(d.trackCount)&&d.trackCount>0)spec.push(d.trackCount+' tracks');
        if(Number.isFinite(d.fixingDepthMm)&&d.fixingDepthMm>0)spec.push(d.fixingDepthMm+' mm fixing depth');
        if(designOnly)spec.push(decimals.format(s.width)+' mm track span required. Confirm track and supports before fabrication');
        if(typeof d.fixingNote==='string'&&d.fixingNote.length<=500)spec.push(d.fixingNote);
        text('wm-telescopic-spec',spec.join(' · '));
        assign(byId('wm-telescopic-site-notes'),'hidden',!spec.length);
        assign(byId('calc-user-form')?.querySelector('[type=submit]'),'disabled',designOnly);
        const f=byId('wm-telescopic-preview');
        const svg=d.svg;
        if(f&&typeof svg==='string'&&svg.length<=200000&&/^\s*<svg[\s>]/.test(svg)&&!/<(?:script|foreignObject|iframe|image|use)\b|\son[a-z]+\s*=|\b(?:href|xlink:href)\s*=/i.test(svg)){
          this.slideSvg=this.tint(svg,s.finish);
          const viewBox=new DOMParser().parseFromString(this.slideSvg,'image/svg+xml').documentElement
            .getAttribute('viewBox')?.trim().split(/[,\s]+/).map(Number);
          if(viewBox?.[2]>0&&viewBox?.[3]>0)f.style.setProperty('--wm-svg-ratio',String(viewBox[2]/viewBox[3]));

          this.showDrawing(this.slideSvg);
          const image=f.querySelector('img');
          image.alt=d.configuration+' telescopic partition – '+s.width+' by '+s.height+' mm';
          f.classList.add('has-preview');
          const nodes=this.panelNodes(new DOMParser().parseFromString(svg,'image/svg+xml'));
          this.setMotionControl(false,nodes);
          assign(byId('wm-telescopic-motion'),'hidden',!nodes.length);
          assign(byId('wm-telescopic-print'),'hidden',!d.fabrication);
          const drawingArea=f.querySelector('.wm-telescopic-drawing');
          if(drawingArea)drawingArea.style.cursor=nodes.length?'pointer':'';
          text('wm-telescopic-motion-status',nodes.length?'Tap the drawing to slide.':'');
        }
        if(!designOnly&&this.touched&&typeof trackCalculatorCalculation==='function')trackCalculatorCalculation(amount.lineTotal,Number(d.areaSqft)||0,{layout:d.configuration,glass:s.glass,finish:s.finish},this.productId,JSON.stringify(s));
      }catch{
        if(this.generation!==generation)return;
        assign(byId('wm-telescopic-preview'),'hidden',true);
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
      const measure=open?this.clearOpening(doc,panels,this.current.resolved):null;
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
        this.setMotionControl(open,panels);
        control.setAttribute('aria-pressed',String(open));
        text('wm-telescopic-motion-status',measure?
          measure.side+' clear: '+decimals.format(Math.round(measure.mm))+' mm · '+measure.percent.toFixed(1)+'%':
          open?'Open position: sliding leaves stack beside the fixed panels.':'Closed position: the glass spans the opening.');
        if(document.visibilityState==='visible'&&window.matchMedia('(pointer: coarse)').matches&&typeof navigator.vibrate==='function'){
          try{navigator.vibrate(12);}catch{}
        }
      };
      image.addEventListener('load',()=>{this.settleTimer=setTimeout(done,reduce?0:motionMs);},{once:true,signal:motion.signal});
      image.addEventListener('error',()=>{control.disabled=false;text('wm-telescopic-motion-status','Movement preview could not load. Try again.');},{once:true,signal:motion.signal});
      this.showDrawing(new XMLSerializer().serializeToString(doc.documentElement));
    }
    serviceNote(area){
      return area==='outside_telangana'
        ? 'Delivery only. Your local installer fits it; we provide a fixing guide and support by video and phone. Freight is confirmed separately.'
        : (area==='hyderabad'?'Hyderabad':'Rest of Telangana')+' · Supply + fitting. Site preparation is separate.';
    }
    setMotionControl(open,panels){
      const button=byId('wm-telescopic-motion');
      if(!button)return;
      const s=this.current?.resolved;
      const centre=s?.configuration==='2+2';
      const right=s?.stackSide!=='left';
      button.setAttribute('aria-label',open?'Close panels':'Open panels');
      button.title=open?'Close panels':'Open panels';
      button.querySelector('span').textContent=centre?(open?'→←':'←→'):((right!==open)?'→':'←');
      if(s&&panels?.length){
        const root=new DOMParser().parseFromString(this.slideSvg,'image/svg+xml').documentElement;
        const box=(root.getAttribute('viewBox')||'').split(/[,\s]+/).map(Number);
        const leaves=panels.filter(p=>!p.fixed);
        const p=right&&!centre?leaves[leaves.length-1]:leaves[0];
        const target=p&&box[2]>0?100*(p.x+(open?p.delta:0)+p.width/2-box[0])/box[2]:50;
        button.style.setProperty('--motion-x',Math.min(90,Math.max(10,target))+'%');
      }
    }
    drawingData(){
      if(!this.slideSvg)return '';
      const bytes=new TextEncoder().encode(this.slideSvg);
      let binary='';
      for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      return 'data:image/svg+xml;base64,'+btoa(binary);
    }
    savedEstimate(){
      const c=this.current;
      if(!c||c.d.status!=='budget'||!this.slideSvg||JSON.stringify(this.getSelection())!==c.key)return null;
      const {s,d}=c;
      const selection=this.getCalculatorSelections();
      const details=[
        {label:'Opening',value:s.width+' × '+s.height+' mm'},
        {label:'Quantity',value:String(s.qty)},
        {label:'Layout',value:d.configuration+' · '+selection.design},
        {label:'Profile',value:'16 × 45 mm · '+selection.color},
        {label:'Glass',value:d.glassLabel||selection.glass},
        {label:'Track & fixing depth',value:d.trackCount+' tracks · '+d.fixingDepthMm+' mm'},
        {label:'Supply',value:currency.format(d.supplyAmount)},
        {label:'Fitting',value:d.fittingAmount>0?currency.format(d.fittingAmount):'Not included'},
        {label:'Service',value:this.serviceNote(s.serviceArea)}
      ];
      const drawing=this.drawingData();
      return {widthMm:s.width,heightMm:s.height,quantity:s.qty,amount:d.priceBeforeGst.lineTotal,
        details,drawing,serviceScope:d.serviceScope,selection:s};
    }
    printDesign(){
      const c=this.current;
      if(!c||!c.d?.fabrication||!this.slideSvg||JSON.stringify(this.getSelection())!==c.key)return;
      const {s,d}=c;
      const designOnly=d.status==='measured_quote';
      const view=window.open('','_blank');
      if(!view){text('wm-telescopic-motion-status','Allow pop-ups to open the design PDF.');return;}
      view.opener=null;
      const doc=view.document;
      const add=(tag,body,parent=doc.body)=>{
        const el=doc.createElement(tag);if(body)el.textContent=body;parent.append(el);return el;
      };
      doc.title='WoodenMax · Telescopic partition design';
      add('style','@page{size:A4;margin:12mm}body{font:11pt system-ui;color:#172033;max-width:185mm;margin:1rem auto;padding:0 8px}h1{font-size:20pt;margin:.2rem 0}h2{font-size:13pt;margin:.85rem 0 .25rem}p{margin:.35rem 0}img{display:block;width:100%;max-height:145mm;object-fit:contain}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #d8dee7;padding:.2rem .4rem;text-align:left}thead{display:table-header-group}tr{break-inside:avoid}button{padding:.5rem .8rem}@media print{button{display:none}body{margin:0;padding:0}}',doc.head);
      const button=add('button','Print / Save PDF'); button.disabled=true;
      button.addEventListener('click',()=>view.print());
      add('p','WOODENMAX · 16 × 45 mm telescopic system');
      add('h1',d.configuration+' telescopic partition · Design sheet');
      add('p',s.width+' × '+s.height+' mm opening · '+s.qty+' set(s) · '+this.getCalculatorSelections().design);
      if(designOnly)add('p','Planning drawing only. Track specification, fitting and price must be confirmed before fabrication.');
      const img=add('img'); img.alt='Closed elevation and track plan';
      img.addEventListener('load',()=>{button.disabled=false;},{once:true}); img.src=this.drawingData();
      add('p',d.trackCount+' tracks · '+d.fixingDepthMm+' mm fixing depth · '+this.getCalculatorSelections().color);
      if(designOnly)add('p','Required track span per lane: '+decimals.format(s.width)+' mm (not a stock or cut length).');
      if(Number.isFinite(d.areaSqft))add('p','Opening area: '+decimals.format(d.areaSqft)+' sq ft per set.');
      if(d.unitWeightKg>0)add('p','Installed weight estimate: '+decimals.format(d.unitWeightKg)+' kg/set');
      add('h2','Panel and glass sizes · mm');
      const table=add('table'), head=add('thead',null,table), titles=add('tr',null,head), tbody=add('tbody',null,table);
      for(const name of ['Panel / sash size','Zone','Glass','Size','Qty'])add('th',name,titles);
      for(const panel of (d.fabrication.panels||[]))for(const z of (panel.zones||[])){
        const row=add('tr',null,tbody);
        for(const val of [panel.label+' '+(panel.role==='fixed'?'fixed':'sliding')+' · '+panel.widthMm+' × '+panel.heightMm,z.label,z.glassLabel,
          z.widthMm+' × '+z.heightMm,String(z.quantity||1)])add('td',String(val??''),row);
      }
      const profileCuts=(d.fabrication.profileCuts||[]).filter(c=>!designOnly||!/track|rail stock/i.test(String(c.label||'')));
      if(profileCuts.length){
        add('h2',designOnly?'Panel profiles · planning lengths':'Profile schedule · per opening');
        const cutTable=add('table'),headers=add('tr',null,add('thead',null,cutTable)), body=add('tbody',null,cutTable);
        for(const label of ['Profile','Panel','Length (mm)','Qty','Joint'])add('th',label,headers);
        for(const cut of profileCuts){
          const row=add('tr',null,body);
          for(const value of [cut.label,cut.panel,cut.lengthMm,cut.quantity,cut.angle])add('td',String(value??''),row);
        }
      }
      add('h2','Before fabrication');
      add('p','Confirm the measured opening, substrate, fixing and glazing templates with the fabricator before cutting. This is not an approved workshop drawing.');
      if(d.fixingNote)add('p',d.fixingNote);
      add('p',designOnly?'Fitting suitability, supports and hardware must be checked on the measured quote.':this.serviceNote(s.serviceArea));
    }
    getCalculatorSelections(){
      const current=this.current;
      if(!current)return {};
      const s=current.s, label=id=>byId(id)?.selectedOptions[0]?.textContent||'';
      return {width:s.width,height:s.height,unit:'mm',numberOfWindows:s.qty,panelConfig:current.d.configuration,profile:'16 × 45 mm',glass:current.d.glassLabel||label('calc-glass'),design:label('calc-design-preset'),color:label('calc-color'),scope:this.serviceNote(s.serviceArea)};
    }
    submitUserDetails(userDetails){
      if(this.isSubmittingEmail||!this.current||this.current.d.status!=='budget'||JSON.stringify(this.getSelection())!==JSON.stringify(this.current.s))return;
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
