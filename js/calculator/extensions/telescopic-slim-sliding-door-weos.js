/* WoodenMax's 16 x 45 mm telescopic calculator. Sell prices and layouts are computed by CutList. */
(() => {
  'use strict';
  if (typeof PriceCalculatorBase !== 'function' || typeof createExtensionInitCalculator !== 'function') return;
  const base = 'https://weos.allukraft.com/api/public/woodenmax/';
  const byId = id => document.getElementById(id);
  const text = (id, value) => { const el=byId(id); if(el) el.textContent=value; };
  const decimals = new Intl.NumberFormat('en-IN',{maximumFractionDigits:2});
  const currency = new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});
  const motionMs = 1900;
  const roomBase='https://weos.allukraft.com/static/';
  let roomModulePromise=null;
  const loadRoomModule=()=>{
    if(roomModulePromise)return roomModulePromise;
    const load=(kind,url)=>new Promise((resolve,reject)=>{
      const el=document.createElement(kind==='css'?'link':'script');
      if(kind==='css'){el.rel='stylesheet';el.href=url;}
      else {el.src=url;el.async=true;}
      const fail=()=>{clearTimeout(timer);el.onload=null;el.onerror=null;el.remove();reject(new Error('Room view asset not available'));};
      const timer=setTimeout(fail,12000);
      el.onload=()=>{clearTimeout(timer);resolve(el);};
      el.onerror=fail;
      document.head.append(el);
    });
    roomModulePromise=Promise.all([
      load('css',roomBase+'room-view.css?v=20261225-room-v7'),
      typeof window.WeosRoomPreview?.open==='function'?Promise.resolve():load('js',roomBase+'room-view.js?v=20261225-room-v7')
    ]).then(()=>{
      if(typeof window.WeosRoomPreview?.open!=='function')throw new Error('Room view unavailable');
      return window.WeosRoomPreview;
    }).catch(error=>{roomModulePromise=null;throw error;});
    return roomModulePromise;
  };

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
  // Match the authoritative public WEOS drawing envelope (500,000 UTF-8
  // bytes); dense multi-panel designs can legitimately exceed 200,000 chars.
  const verifiedDrawing=(svg,panelCount)=>{
    if(typeof svg!=='string'||new TextEncoder().encode(svg).length>500000||
       !/^\s*<svg[\s>]/.test(svg)||/<(?:script|foreignObject|iframe|image|use)\b|\son[a-z]+\s*=|\b(?:href|xlink:href)\s*=/i.test(svg))return null;
    const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
    const root=doc.documentElement;
    if(root.localName!=='svg'||doc.querySelector('parsererror'))return null;
    const leaves=root.querySelectorAll('g[data-partition-panel][data-draft-panel]');
    if(!Number.isInteger(panelCount)||panelCount<2||leaves.length!==panelCount)return null;
    return root;
  };
  class Telescopic extends PriceCalculatorBase {
    constructor(...args) {
      super(...args);
      this.generation=0;
      const container=byId(this.containerId);
      for (const [id,key] of [['calc-width','defaultWidth'],['calc-height','defaultHeight']]) {
        const initial=container?.dataset[key];
        if(initial&&/^\d{3,4}(?:\.\d{1,2})?$/.test(initial)) assign(byId(id),'value',initial);
      }
      if (container) container.telescopicEstimate=()=>this.savedEstimate();
      document.addEventListener('wm-telescopic-edit',e=>this.restoreSelection(e.detail));
      this.loadOptions();
    }
    setupEventListeners() {
      const container=byId(this.containerId);
      ['input','change'].forEach(event=>container?.addEventListener(event,e=>{if(e.isTrusted&&e.target.closest('input:not([id^=calc-user]),select:not([id^=calc-user])')){this.touched=true;this.publicLinkError=null;}},true));
      super.setupEventListeners();
      document.querySelectorAll('[data-wm-tel-size]').forEach(link=>link.addEventListener('click',()=>{
        const [width,height,layout]=link.dataset.wmTelSize.split(',');
        if(!width||!height||!layout)return;
        assign(byId('calc-unit'),'value','ft');
        assign(byId('calc-width'),'value',width);
        assign(byId('calc-height'),'value',height);
        this.touched=true;
        this.updateUnitHints();
        this.updateAreaDisplay();
        this.fabricZones=[]; this.priorFabricZone='';this.publicLinkError=null;
        if(this.optionsReady){
          const field=byId('calc-panel-config');
          if(field&&Array.from(field.options).some(option=>option.value===layout))field.value=layout;
          this.refreshDecorativeOptions();
          this.calculate();
        }else{
          this.pendingSampleLayout=layout;
        }
      }));
      for (const id of ['calc-color','calc-stack-side','calc-service-area'])
        byId(id)?.addEventListener('change',() => this.calculate());
      byId('calc-design-preset')?.addEventListener('change',()=>{
        this.fabricZones=[]; this.priorFabricZone='';
        this.refreshGlassOptions();
        this.refreshDecorativeOptions();
        this.syncGallery();
        this.calculate();
      });
      byId('calc-glass')?.addEventListener('change',()=>{this.refreshDecorativeOptions();this.calculate();});
      byId('calc-panel-config')?.addEventListener('change',()=>{
        this.fabricZones=[]; this.priorFabricZone='';
        this.refreshDecorativeOptions();
        this.calculate();
      });
      byId('calc-fabric-mode')?.addEventListener('change',()=>{this.refreshFabricFields();this.calculate();});
      for(const id of ['calc-accent-glass','calc-fabric-panel','calc-fabric-zone'])
        byId(id)?.addEventListener('change',()=>{this.priorFabricZone='';this.calculate();});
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
        if(this.pendingSampleLayout&&layoutOptions.some(x=>x.id===this.pendingSampleLayout))
          assign(byId('calc-panel-config'),'value',this.pendingSampleLayout);
        this.optionData=d;
        formatOptions('calc-design-preset',d.designPresets,byId(this.containerId)?.dataset.defaultDesign||'plain');
        this.refreshGlassOptions();
        this.refreshDecorativeOptions();
        formatOptions('calc-color',d.finishes,byId(this.containerId)?.dataset.defaultFinish||'brush_gold');
        formatOptions('calc-service-area',d.serviceAreas,'hyderabad');
        this.optionsReady=true;
        const store=window.WoodenMaxQuoteStore;
        const editing=store?.get?.(store?.getEditing?.());
        if(!new URLSearchParams(location.hash.slice(1)).has('designPreset')&&!this.pendingSampleLayout&&editing?.telescopicEstimate && new URL(editing.pageUrl,location.href).pathname===location.pathname)
          this.restoreSelection(editing.telescopicEstimate.selection);
        this.pendingSampleLayout=null;
        this.renderGallery();
        this.restorePublicLink();
        this.calculate();
      } catch {
        assign(byId('wm-telescopic-preview'),'hidden',true);
        text('wm-telescopic-status','Calculator options are temporarily unavailable. Try again or ask for a measured quote.');
        assign(byId('wm-telescopic-retry'),'hidden',false);
      } finally {this.loadingOptions=false;}
    }
    validateReadyPackage(option){
      const p=option?.readyPackage,d=this.optionData;
      if(!p||!d||!this.autoLayout||p.configuration!=='auto')return false;
      if(!option.allowedGlasses?.includes(p.glass)||!d.glasses.some(g=>g.id===p.glass))return false;
      if(p.accentGlass!=null&&(!option.allowedAccentGlasses?.includes(p.accentGlass)||p.accentGlass===p.glass||
        !d.glasses.some(g=>g.id===p.accentGlass&&(!option.accentGlassThicknessMatch||
          g.thicknessMm===d.glasses.find(g=>g.id===p.glass)?.thicknessMm))))return false;
      if(Boolean(option.allowedAccentGlasses?.length)!==Boolean(p.accentGlass))return false;
      return p.fabricMode==='none'&&p.fabricPanel==null&&p.fabricZone==null&&p.fabricPattern==null;
    }
    setupPackageControls(){
      const container=byId(this.containerId);
      if(!container||container.dataset.readyPackageControls==='true')return;
      if(!this.optionData?.designPresets?.some(p=>this.validateReadyPackage(p)))return;
      const main=container.querySelector('.wm-telescopic-main-fields');
      const advanced=byId('calc-design-preset')?.closest('.wm-telescopic-options-fields');
      const layout=byId('calc-panel-config')?.closest('.calc-group');
      const finish=byId('calc-color')?.closest('.calc-group');
      const service=byId('calc-service-area')?.closest('.calc-group');
      if(!main||!advanced||!layout||!finish||!service)return;
      // Keep actual selects with their existing events and pricing roles;
      // move finish and service location to the simple sizing controls.
      finish.classList.add('wm-telescopic-package-finish');
      service.classList.add('wm-telescopic-package-service');
      main.append(finish,service);
      advanced.prepend(layout);
      const layoutNote=byId('wm-telescopic-auto-layout');
      if(layoutNote){
        const glassNote=document.createElement('p');
        glassNote.id='wm-telescopic-package-glass';
        glassNote.className='wm-telescopic-package-glass';
        layoutNote.after(glassNote);
      }
      const heading=advanced.closest('details')?.querySelector('summary');
      if(heading)heading.textContent='Customize layout, glass & estimate details';
      container.dataset.readyPackageControls='true';
    }
    applyReadyPackage(option,{closeGallery=false}={}){
      if(!this.validateReadyPackage(option))return false;
      const p=option.readyPackage;
      // Choosing a new package explicitly replaces prior custom glazing and
      // panel choices, but never changes the user's opening, finish, or delivery.
      byId('calc-design-preset').value=option.id;
      byId('calc-panel-config').value=p.configuration;
      this.fabricZones=[];this.priorFabricZone='';this.fabricPatternChoice='';
      this.refreshGlassOptions();
      byId('calc-glass').value=p.glass;
      this.refreshDecorativeOptions(p);
      const accent=byId('calc-accent-glass');
      if(accent&&p.accentGlass!=null)accent.value=p.accentGlass;
      const mode=byId('calc-fabric-mode');
      if(mode)mode.value=p.fabricMode;
      this.refreshFabricFields(p);
      this.touched=true;this.publicLinkError=null;
      this.syncGallery();
      if(closeGallery){
        const gallery=byId('wm-telescopic-design-gallery');
        if(gallery)gallery.open=false;
        const details=byId('calc-design-preset')?.closest('details.wm-telescopic-options');
        if(details)details.open=false;
      }
      return true;
    }
    renderGallery(){
      const field=byId('calc-design-preset');
      const options=this.optionData?.designPresets||[];
      if(!field||!options.some(x=>x.thumbnailUrl))return;
      this.setupPackageControls();
      const hasPackages=options.some(x=>this.validateReadyPackage(x));
      let gallery=byId('wm-telescopic-design-gallery');
      if(!gallery){
        gallery=document.createElement('details');
        gallery.id='wm-telescopic-design-gallery';
        gallery.className='wm-telescopic-gallery';
        const summary=document.createElement('summary');
        summary.textContent='Browse design gallery ('+options.filter(x=>x.thumbnailUrl).length+(hasPackages?' ready packages)':' designs)');
        gallery.append(summary);
        const section=field.closest('details.wm-telescopic-options');
        if(section)section.before(gallery);
        else field.closest('.wm-telescopic-options-fields')?.after(gallery);
      }
      const grid=document.createElement('div');
      grid.className='wm-telescopic-gallery-groups';
      if(hasPackages){
        const note=document.createElement('p');
        note.className='wm-telescopic-package-guide';
        note.textContent='Choose a ready package to load its complete design and matching glass with automatic panel count. Change your opening size or finish; previous custom glass and layout selections are replaced. Extra options remain under Customize.';
        grid.append(note);
      }
      for(const [category,label] of [['glass','Glass patterns'],['arches','Arched designs'],['georgian','Georgian & geometric designs']]){
        const cards=options.filter(x=>(x.category||'glass')===category&&x.thumbnailUrl);
        if(!cards.length)continue;
        const heading=document.createElement('p');
        heading.className='wm-telescopic-gallery-heading';
        heading.textContent=label;
        const row=document.createElement('div');
        row.className='wm-telescopic-gallery-grid';
        for(const option of cards){
          const imageUrl=new URL(option.thumbnailUrl,base);
          if(imageUrl.origin!==new URL(base).origin||imageUrl.pathname!==new URL(base+'telescopic-gallery/'+option.id).pathname)continue;
          const button=document.createElement('button');
          button.type='button';button.className='wm-telescopic-gallery-card';
          button.dataset.designPreset=option.id;button.setAttribute('aria-pressed','false');
          if(hasPackages)button.setAttribute('aria-label','Load ready package: '+option.label);
          const img=new Image();img.src=imageUrl.href;img.alt='';img.loading='lazy';img.decoding='async';
          const name=document.createElement('span');name.textContent=option.label;
          button.append(img,name);
          button.addEventListener('click',()=>{
            if(hasPackages){
              if(!this.applyReadyPackage(option,{closeGallery:true})){
                text('wm-telescopic-status','This ready package is temporarily unavailable. Choose another design or use Customize.');
                return;
              }
            }else{
              field.value=option.id;
              this.fabricZones=[];this.priorFabricZone='';this.touched=true;this.publicLinkError=null;
              this.refreshGlassOptions();this.refreshDecorativeOptions();this.syncGallery();
              const section=field.closest('details.wm-telescopic-options');if(section)section.open=true;
            }
            this.calculate();
          });
          row.append(button);
        }
        grid.append(heading,row);
      }
      gallery.querySelector('.wm-telescopic-gallery-groups')?.remove();
      gallery.append(grid);
      this.syncGallery();
    }
    syncGallery(){
      const current=byId('calc-design-preset')?.value;
      byId('wm-telescopic-design-gallery')?.querySelectorAll('button[data-design-preset]').forEach(button=>{
        button.setAttribute('aria-pressed',String(button.dataset.designPreset===current));
      });
    }
    restorePublicLink(){
      const params=new URLSearchParams(location.hash.slice(1));
      if(!params.has('designPreset'))return;
      const error=()=>{
        this.publicLinkError='This shared design link has an unsupported or incompatible option. Choose the required design and settings again.';
        const gallery=byId('wm-telescopic-design-gallery');
        const outer=byId('calc-design-preset')?.closest('details.wm-telescopic-options');
        if(outer)outer.open=true;
      };
      const setOption=(key,id)=>{
        if(!params.has(key))return true;
        const field=byId(id),value=params.get(key);
        if(!field||!Array.from(field.options).some(o=>o.value===value))return false;
        field.value=value;return true;
      };
      if(!setOption('designPreset','calc-design-preset')){error();return;}
      // A shared link that names just a design and simple dimensions opens
      // the ready package. Links with explicit glazing/layout/fabric retain
      // exactly those advanced choices; the package must not overwrite them.
      const packageOnly=!['configuration','glass','accentGlass','fabricMode','fabricPattern','fabricPanel','fabricZone'].some(key=>params.has(key));
      const preset=this.optionData?.designPresets?.find(x=>x.id===params.get('designPreset'));
      if(packageOnly&&this.validateReadyPackage(preset))this.applyReadyPackage(preset);
      this.refreshGlassOptions();
      if(!setOption('configuration','calc-panel-config')||!setOption('glass','calc-glass')||
        !setOption('finish','calc-color')||!setOption('serviceArea','calc-service-area')){error();return;}
      for(const [key,id] of [['width_mm','calc-width'],['height_mm','calc-height']]){
        if(!params.has(key))continue;
        const value=params.get(key);
        if(!/^\d+(?:\.\d{1,2})?$/.test(value)||Number(value)<=0){error();return;}
      }
      if(params.has('qty')&&(!/^\d+$/.test(params.get('qty'))||Number(params.get('qty'))<1||Number(params.get('qty'))>20)){error();return;}
      if(params.has('width_mm')||params.has('height_mm')){
        const prior=this.getSelection();
        if(prior){byId('calc-width').value=prior.width;byId('calc-height').value=prior.height;}
        byId('calc-unit').value='mm';
        if(params.has('width_mm'))byId('calc-width').value=params.get('width_mm');
        if(params.has('height_mm'))byId('calc-height').value=params.get('height_mm');
      }
      if(params.has('qty'))byId('calc-number').value=params.get('qty');
      this.fabricZones=[];this.priorFabricZone='';this.refreshDecorativeOptions(packageOnly?preset?.readyPackage||{}:{});
      if(params.has('accentGlass')&&(byId('calc-accent-glass')?.disabled||!setOption('accentGlass','calc-accent-glass'))){error();return;}
      if(!this.restoreFabricLink(params)){error();return;}
      this.updateUnitHints();
      this.syncGallery();
      const gallery=byId('wm-telescopic-design-gallery');
      if(gallery&&!packageOnly){const outer=byId('calc-design-preset')?.closest('details.wm-telescopic-options');if(outer)outer.open=true;gallery.open=true;}
      this.touched=true;
    }
    restoreFabricLink(params){
      if(!['fabricMode','fabricPattern','fabricPanel','fabricZone'].some(key=>params.has(key)))return true;
      const mode=params.get('fabricMode')||'none';
      const field=byId('calc-fabric-mode');
      if(!this.fabricEnabled||!field||!Array.from(field.options).some(o=>o.value===mode))return false;
      const pattern=params.get('fabricPattern'), rawPanel=params.get('fabricPanel'),zone=params.get('fabricZone');
      const needsPanel=mode==='one-panel'||mode==='one-zone',needsZone=mode==='one-zone';
      if(params.has('fabricPattern')&&(mode==='none'||!pattern||!this.optionData?.fabricPatterns?.some(p=>p.id===pattern&&/^[a-z0-9-]{1,40}$/.test(p.id))))return false;
      if((needsPanel&&(!rawPanel||!(/^[1-6]$/).test(rawPanel)))||(!needsPanel&&params.has('fabricPanel')))return false;
      if((needsZone&&(!zone||!(/^1[A-Z]{0,12}$/).test(zone)))||(!needsZone&&params.has('fabricZone')))return false;
      const panel=rawPanel?Number(rawPanel):undefined;
      const layout=byId('calc-panel-config')?.value;
      const parts=layout?.split('+').map(Number);
      if(panel&&parts?.length===2&&parts.every(Number.isFinite)&&panel>parts[0]+parts[1])return false;
      field.value=mode;
      if(pattern)this.fabricPatternChoice=pattern;
      this.priorFabricZone=needsZone?panel+'_'+zone:'';
      this.refreshFabricFields({fabricPanel:panel});
      if(needsPanel&&mode==='one-panel'&&byId('calc-fabric-panel')?.value!==String(panel))return false;
      return !pattern||this.fabricPatternChoice===pattern;
    }
    restoreSelection(s){
      if(!this.optionsReady||!s)return;
      const set=(id,value)=>{const node=byId(id);if(node)node.value=String(value);};
      set('calc-unit','mm'); set('calc-width',s.width); set('calc-height',s.height);
      set('calc-panel-config',s.configuration);
      set('calc-design-preset',s.designPreset||'plain');
      this.refreshGlassOptions();
      set('calc-glass',s.glass); set('calc-color',s.finish); set('calc-number',s.qty); set('calc-stack-side',s.stackSide);
      this.fabricPatternChoice=s.fabricPattern||'';
      this.priorFabricZone=Number.isInteger(s.fabricPanel)&&s.fabricZone?s.fabricPanel+'_'+s.fabricZone:'';
      this.refreshDecorativeOptions(s);
      set('calc-service-area',s.serviceArea==='outside_hyderabad'?'outside_telangana':s.serviceArea);
      this.syncGallery();
      this.calculate();
    }
    refreshGlassOptions(){
      const d=this.optionData;
      if(!d)return;
      const preset=d.designPresets.find(x=>x.id===byId('calc-design-preset')?.value);
      const glasses=d.glasses.filter(x=>preset?.allowedGlasses?.includes(x.id));
      formatOptions('calc-glass',glasses,byId(this.containerId)?.dataset.defaultGlass||'fluted_8_clear');
      // The mixed preset determines both pane types, rather than pretending
      // this selector can change the already specified alternating pattern.
      byId('calc-glass').disabled=preset?.id==='mixed-fluted';
    }
    refreshDecorativeOptions(prior={}){
      const d=this.optionData;
      const extra=byId('wm-telescopic-decorative-options');
      this.fabricEnabled=Array.isArray(d?.fabricModes)&&d.fabricModes.length>0;
      assign(extra,'hidden',!this.fabricEnabled);
      if(!this.fabricEnabled)return;
      const preset=d.designPresets.find(x=>x.id===byId('calc-design-preset')?.value);
      const baseGlass=byId('calc-glass').value;
      const allowedAccents=preset?.allowedAccentGlasses||[];
      const matchedThickness=preset?.accentGlassThicknessMatch===true;
      const baseThickness=d.glasses.find(x=>x.id===baseGlass)?.thicknessMm;
      const accents=d.glasses.filter(x=>allowedAccents.includes(x.id)&&x.id!==baseGlass&&
        (!matchedThickness||(Number(baseThickness)>0&&Number(x.thicknessMm)===Number(baseThickness))));
      const accent=byId('calc-accent-glass');
      const baseLabel=document.querySelector('label[for="calc-glass"]');
      const accentLabel=document.querySelector('label[for="calc-accent-glass"]');
      if(baseLabel)baseLabel.textContent=accents.length?(matchedThickness?'Main / inside arch glass':'Base / outside glass'):'Glass type';
      if(accentLabel)accentLabel.textContent=matchedThickness?'Outer glass around arch (same thickness)':'Accent glass inside pattern';
      assign(byId('wm-telescopic-accent-group'),'hidden',!accents.length);
      if(accents.length){
        formatOptions('calc-accent-glass',accents,prior.accentGlass||byId(this.containerId)?.dataset.defaultAccentGlass||(baseGlass==='fluted_8_brown'?'fluted_8_clear':'fluted_8_brown'));
        if(prior.accentGlass&&accents.some(x=>x.id===prior.accentGlass))accent.value=prior.accentGlass;
      } else if(accent){accent.value='';accent.disabled=true;}
      const allowed=preset?.allowedFabricModes||['none'];
      const modes=d.fabricModes.filter(x=>allowed.includes(x.id));
      if(modes.length){
        formatOptions('calc-fabric-mode',modes,'none');
        if(prior.fabricMode&&modes.some(x=>x.id===prior.fabricMode))byId('calc-fabric-mode').value=prior.fabricMode;
      }
      this.refreshFabricFields(prior);
    }
    renderFabricSwatches(mode){
      const extra=byId('wm-telescopic-decorative-options');
      if(!extra)return;
      let box=byId('wm-telescopic-fabric-swatches');
      const patterns=(this.optionData?.fabricPatterns||[]).filter(v=>
        /^[a-z0-9-]{1,40}$/.test(v?.id)&&typeof v.label==='string'&&v.label.length<100).slice(0,24);
      if(!patterns.length){assign(box,'hidden',true);return;}
      if(!box){
        box=document.createElement('fieldset');
        box.id='wm-telescopic-fabric-swatches';
        const legend=document.createElement('legend');
        legend.textContent='Fabric glass pattern';
        const choices=document.createElement('div');
        choices.className='wm-telescopic-fabric-choices';
        const note=document.createElement('small');
        note.textContent='Screen swatches are indicative; confirm the current physical sample before ordering.';
        box.append(legend,choices,note);
        extra.append(box);
      }
      const choices=box.querySelector('.wm-telescopic-fabric-choices');
      const key=JSON.stringify(patterns);
      if(this.fabricSwatchKey!==key){
        const frag=document.createDocumentFragment();
        for(const row of patterns){
          const label=document.createElement('label');
          const input=document.createElement('input');
          input.type='radio'; input.name='wm-telescopic-fabric-pattern'; input.value=row.id;
          const img=document.createElement('img');
          const oldSamples=new Set(['champagne-bronze','black-brown-thread','metalam-black','black-gold-sandwaves','metalam-silver']);
          let thumbnail=oldSamples.has(row.id)?'/images/products/telescope-windows/fabric/'+row.id+'.webp':'';
          if(typeof row.thumbnailUrl==='string'){
            try{
              const url=new URL(row.thumbnailUrl,roomBase);
              if(url.origin===new URL(roomBase).origin&&url.pathname==='/static/fabric-swatches/'+row.id+'.webp')thumbnail=url.href;
            }catch{}
          }
          if(thumbnail){img.src=thumbnail;img.alt='';img.width=60;img.height=60;img.loading='lazy';img.addEventListener('error',()=>img.remove(),{once:true});}
          const caption=document.createElement('span');
          caption.textContent=row.label;
          if(typeof row.appearanceNote==='string'&&row.appearanceNote.length<=240)label.title=row.appearanceNote;
          input.addEventListener('change',()=>{this.fabricPatternChoice=input.value;this.calculate();});
          label.append(input);if(thumbnail)label.append(img);label.append(caption);frag.append(label);
        }
        choices.replaceChildren(frag);
        this.fabricSwatchKey=key;
      }
      box.hidden=mode==='none';
      if(!box.hidden){
        if(!patterns.some(p=>p.id===this.fabricPatternChoice))this.fabricPatternChoice=patterns[0].id;
        for(const item of choices.querySelectorAll('input'))item.checked=item.value===this.fabricPatternChoice;
      }
    }
    refreshFabricFields(prior={}){
      const mode=byId('calc-fabric-mode')?.value||'none', config=byId('calc-panel-config')?.value;
      this.renderFabricSwatches(mode);
      const parts=config?.split('+').map(Number);
      const known=parts?.length===2&&parts.every(Number.isFinite)?parts[0]+parts[1]:this.lastPanelCount||6;
      const panels=Array.from({length:Math.min(6,known)},(_,i)=>({id:String(i+1),label:'Panel '+(i+1)}));
      const panel=byId('calc-fabric-panel');
      assign(byId('wm-telescopic-fabric-panel-group'),'hidden',mode!=='one-panel');
      if(mode==='one-panel'&&panels.length){
        const previous=String(prior.fabricPanel||panel?.value||'');
        formatOptions('calc-fabric-panel',panels,previous||'1');
        if(previous&&panels.some(x=>x.id===previous))panel.value=previous;
        else if(previous&&panel){
          panel.prepend(new Option('Choose a valid panel',''));
          panel.value='';
        }
      }
      const zones=(this.fabricZones||[]).filter(z=>Number.isInteger(z.panel)&&z.panel>=1&&z.panel<=6&&/^1[A-Z]{0,12}$/.test(z.zone)&&typeof z.label==='string').map(z=>({id:z.panel+'_'+z.zone,label:z.label.slice(0,95)}));
      const zone=byId('calc-fabric-zone');
      assign(byId('wm-telescopic-fabric-zone-group'),'hidden',mode!=='one-zone');
      if(mode==='one-zone'&&zone){
        const previous=zone.value;
        zone.replaceChildren(new Option('Choose one glass zone',''),...zones.map(z=>new Option(z.label,z.id)));
        const target=this.priorFabricZone||previous;
        zone.value=zones.some(z=>z.id===target)?target:'';
        zone.disabled=!zones.length;
      }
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
      if(this.fabricEnabled){
        const fabricMode=v('calc-fabric-mode')||'none';
        const accent=byId('calc-accent-glass');
        if(accent&&!accent.disabled&&v('calc-accent-glass'))selection.accentGlass=v('calc-accent-glass');
        if(fabricMode==='one-zone'){
          const zone=v('calc-fabric-zone')||this.priorFabricZone||'';
          const m=/^([1-6])_(1[A-Z]{0,12})$/.exec(zone);
          if(m){selection.fabricMode=fabricMode;selection.fabricPanel=Number(m[1]);selection.fabricZone=m[2];}
        } else if(fabricMode!=='none'){
          selection.fabricMode=fabricMode;
          if(fabricMode==='one-panel'){
            const panel=Number(v('calc-fabric-panel'));
            if(!Number.isInteger(panel)||panel<1||panel>6)return null;
            selection.fabricPanel=panel;
          }
        }
        const pattern=this.fabricPatternChoice;
        if(selection.fabricMode&&this.optionData?.fabricPatterns?.some(x=>x.id===pattern))selection.fabricPattern=pattern;
      }
      return selection;
    }
    clearResult(){
      this.motionListener?.abort(); clearTimeout(this.settleTimer);
      this.current=null; this.lastCalculatedAmounts=null; this.slideOpen=false; this.slideSvg=null; this.displayedSvg=null;
      assign(byId('wm-telescopic-room-view'),'hidden',true);
      text('wm-telescopic-room-status','');
      assign(byId(this.containerId),'telescopicEstimateStatus',null);
      text('wm-telescopic-auto-layout','');
      text('wm-telescopic-package-glass','');
      text('wm-telescopic-region-note','');
      assign(byId('wm-telescopic-extras'),'hidden',true);
      text('calc-area-display','');
      assign(byId('wm-telescopic-unit-price'),'hidden',true);
      assign(byId('wm-telescopic-measured-quote'),'hidden',true);
      assign(byId('wm-telescopic-motion'),'disabled',false);
      assign(byId('wm-telescopic-motion'),'hidden',true);
      this.setMotionControl(false);
      assign(byId('wm-telescopic-site-notes'),'hidden',true);
      text('wm-telescopic-supply','—'); text('wm-telescopic-fitting','—');
      byId('wm-telescopic-motion-status')?.removeAttribute('data-error');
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
      if(this.publicLinkError){this.clearResult();text('wm-telescopic-status',this.publicLinkError);return;}
      const s=this.getSelection(), key=s?JSON.stringify(s):null;
      if(!force&&key&&(key===this.pendingKey||key===this.current?.key))return;
      this.pendingKey=key;
      const generation=++this.generation;
      clearTimeout(this.waiting);
      this.request?.abort();
      this.clearResult();
      assign(byId('wm-telescopic-retry'),'hidden',true);
      assign(byId('wm-telescopic-stack-group'),'hidden',byId('calc-panel-config')?.value==='2+2');
      if(!s){
        const missingPanel=byId('calc-fabric-mode')?.value==='one-panel'&&!byId('calc-fabric-panel')?.value;
        text('wm-telescopic-status',missingPanel?'Choose a valid panel for the selected fabric coverage.':'Enter the finished opening width, height and quantity.');
        return;
      }
      const maxHeight=Number(this.optionData?.limits?.heightMaxMm);
      if(maxHeight>0&&s.height>maxHeight){
        text('wm-telescopic-status','Maximum opening height is '+decimals.format(maxHeight)+' mm'+(maxHeight===3048?' (10 ft).':'.'));
        return;
      }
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
              : 'This layout or glass option does not fit this opening. Try Auto layout or change the selection.';
            text('wm-telescopic-status',message);
            if(s.configuration!=='auto'&&!overPreview){const details=byId('calc-panel-config')?.closest('details');if(details)details.open=true;}
            assign(byId('wm-telescopic-preview'),'hidden',true);
            assign(byId('wm-telescopic-measured-quote'),'hidden',!overPreview);
          }
          return;
        }
        if(!r.ok) throw new Error('No preview');
        const d=await r.json();
        if(this.generation!==generation)return;
        const amount=d.priceBeforeGst;
        const designOnly=d.status==='measured_quote';
        if((!designOnly&&d.status!=='budget')||d.designPreset!==s.designPreset||(s.configuration==='auto'?!/^1\+[1-5]$/.test(d.configuration):d.configuration!==s.configuration)||d.finish!==s.finish||d.glass!==s.glass||d.widthMm!==s.width||d.heightMm!==s.height||d.quantity!==s.qty||d.serviceArea!==s.serviceArea||(!designOnly&&d.serviceScope!==(s.serviceArea==='outside_telangana'?'supply_only':'supply_and_installation'))||d.stackSide!==s.stackSide) throw new Error('Wrong selection');
        if (designOnly && (amount!=null||d.trackVerified!==false||d.requiredTrackSpanMm!==s.width||!d.layoutDecision?.panelCount)) throw new Error('Wrong design preview');
        if (!designOnly&&(amount?.currency!=='INR'||!Number.isFinite(amount.unitPrice)||!Number.isFinite(amount.lineTotal)||amount.unitPrice<=0||Math.abs(amount.unitPrice*s.qty-amount.lineTotal)>0.01*s.qty+0.01)) throw new Error('Wrong amount');
        if (!designOnly&&(![d.supplyAmount,d.fittingAmount,d.fittingPerSet].every(Number.isFinite) ||
            Math.abs(d.supplyAmount+d.fittingAmount-amount.lineTotal)>.02 ||
            Math.abs(d.fittingPerSet*s.qty-d.fittingAmount)>.02)) throw new Error('Wrong breakdown');
        if(this.fabricEnabled&&(s.fabricMode||'none')!==(d.fabricMode||'none'))throw new Error('Wrong fabric selection');
        if(s.accentGlass&&d.accentGlass!==s.accentGlass)throw new Error('Wrong accent');
        if(s.fabricPattern&&d.fabricPattern!==s.fabricPattern)throw new Error('Wrong fabric pattern');
        if(s.fabricPanel&&d.fabricPanel!==s.fabricPanel||s.fabricZone&&d.fabricZone!==s.fabricZone)throw new Error('Wrong fabric coverage');
        const nativeDrawing=verifiedDrawing(d.svg,d.layoutDecision?.panelCount);
        if(!nativeDrawing)throw new Error('Drawing validation failed');
        this.lastPanelCount=d.layoutDecision?.panelCount;
        this.fabricZones=Array.isArray(d.fabricZones)?d.fabricZones.slice(0,50):[];
        if(this.fabricEnabled)this.refreshFabricFields();
        this.priorFabricZone='';
        const resolved={...s,configuration:d.configuration};
        this.current={s,resolved,d,key:JSON.stringify(s)};
        const widths=(d.fabrication?.panels||[]).map(p=>p.widthMm).filter(x=>Number.isFinite(x)&&x>0);
        const panelWidth=d.layoutDecision?.panelWidthMm|| (widths.length?Math.max(...widths):null);
        const prefix=s.configuration==='auto'?'Auto selected ':'Selected ';
        text('wm-telescopic-auto-layout',prefix+d.configuration+(panelWidth?' · '+decimals.format(panelWidth/304.8)+' ft ('+decimals.format(panelWidth)+' mm) per panel':'')+(d.configuration==='2+2'?' · centre opening':'')+(d.layoutDecision?.wideFallback?' · wide-panel layout':'')+'.');
        // When the advanced details are collapsed the selected glass still
        // appears in the package result; no internally priced cost is exposed.
        const packageNote=byId('wm-telescopic-package-glass');
        if(packageNote)packageNote.textContent=[d.glassLabel,d.accentGlassLabel?'Accent: '+d.accentGlassLabel:''].filter(Boolean).join(' · ');
        this.lastCalculatedAmounts=designOnly?null:{perWindowCost:amount.unitPrice,subtotal:amount.lineTotal};
        text('calc-result-per-window',designOnly?'By quote':currency.format(amount.unitPrice));
        text('calc-result-total',designOnly?'By quote':currency.format(amount.lineTotal));
        if(Number.isFinite(d.areaSqft)&&d.areaSqft>0){
          const totalArea=Number.isFinite(d.totalAreaSqft)?d.totalAreaSqft:d.areaSqft*s.qty;
          text('calc-area-display',decimals.format(d.areaSqft)+' sq ft per opening · '+decimals.format(totalArea)+' sq ft total');
        }
        text('wm-telescopic-weight','Estimated weight: '+this.weightLabel(d,s.qty));
        const provisionalTrack=!designOnly&&d.trackVerified===false;
        const pendingFabric=byId('calc-fabric-mode')?.value==='one-zone'&&!s.fabricZone;
        text('wm-telescopic-status',pendingFabric?'Choose the required glass zone. The preview and amount currently exclude fabric glass.':
          designOnly?'Design ready. Track and fitting need confirmation before pricing.':
          provisionalTrack?'Budget includes track allowance. Final track and support need a site check.':'');
        text('wm-telescopic-region-note',designOnly?'Planning drawing only. Confirm track specification and installation separately.':this.serviceNote(s.serviceArea));
        assign(byId('wm-telescopic-measured-quote'),'hidden',!designOnly);
        assign(byId('wm-telescopic-unit-price'),'hidden',designOnly||s.qty<2);
        text('wm-telescopic-supply',designOnly?'By quote':currency.format(d.supplyAmount));
        text('wm-telescopic-fitting',designOnly?'To confirm':d.fittingAmount>0?currency.format(d.fittingAmount)+' ('+currency.format(d.fittingPerSet)+'/set)':'Not included');
        const extras=this.addOnDetails(d,s);
        text('wm-telescopic-extras',extras.map(r=>r.label+': '+r.value).join(' · '));
        assign(byId('wm-telescopic-extras'),'hidden',!extras.length);
        const spec=[];
        if(Number.isInteger(d.trackCount)&&d.trackCount>0)spec.push(d.trackCount+' tracks');
        if(Number.isFinite(d.fixingDepthMm)&&d.fixingDepthMm>0)spec.push(d.fixingDepthMm+' mm fixing depth');
        if(designOnly)spec.push(decimals.format(s.width)+' mm track span required. Confirm track and supports before fabrication');
        if(provisionalTrack&&typeof d.quoteNote==='string')spec.push(d.quoteNote);
        if(typeof d.fixingNote==='string'&&d.fixingNote.length<=500)spec.push(d.fixingNote);
        text('wm-telescopic-spec',spec.join(' · '));
        assign(byId('wm-telescopic-site-notes'),'hidden',!spec.length);
        assign(byId('calc-user-form')?.querySelector('[type=submit]'),'disabled',designOnly||pendingFabric);
        const f=byId('wm-telescopic-preview');
        const svg=d.svg;
        if(f){
          this.slideSvg=this.tint(svg,s.finish);
          const viewBox=new DOMParser().parseFromString(this.slideSvg,'image/svg+xml').documentElement
            .getAttribute('viewBox')?.trim().split(/[,\s]+/).map(Number);
          if(viewBox?.[2]>0&&viewBox?.[3]>0)f.style.setProperty('--wm-svg-ratio',String(viewBox[2]/viewBox[3]));

          this.showDrawing(this.slideSvg);
          const image=f.querySelector('img');
          image.alt=d.configuration+' telescopic partition – '+s.width+' by '+s.height+' mm';
          f.classList.add('has-preview');
          assign(byId(this.containerId),'telescopicEstimateStatus',pendingFabric?null:d.status);
          const nodes=this.panelNodes(new DOMParser().parseFromString(svg,'image/svg+xml'));
          this.setMotionControl(false,nodes);
          assign(byId('wm-telescopic-motion'),'hidden',!nodes.length);
          const drawingArea=f.querySelector('.wm-telescopic-drawing');
          if(drawingArea)drawingArea.style.cursor=nodes.length?'pointer':'';
          text('wm-telescopic-motion-status',nodes.length?'Tap the drawing to slide.':'');
          this.renderRoomButton();
        } else throw new Error('Drawing validation failed');
        if(!designOnly&&this.touched&&typeof trackCalculatorCalculation==='function')trackCalculatorCalculation(amount.lineTotal,Number(d.areaSqft)||0,{layout:d.configuration,glass:s.glass,finish:s.finish},this.productId,JSON.stringify(s));
      }catch(error){
        if(this.generation!==generation)return;
        this.clearResult();
        assign(byId('wm-telescopic-preview'),'hidden',true);
        text('wm-telescopic-status',error?.message==='Drawing validation failed'
          ?'The drawing did not match the returned panel layout. Retry the estimate or request a measured quote.'
          :'The live estimate could not load. Try again or request a measured quote.');
        assign(byId('wm-telescopic-retry'),'hidden',false);
      }finally{clearTimeout(timer);if(this.generation===generation)this.pendingKey=null;}
    }
    tint(svg,finish){
      // Keep WEOS's polished art in both the estimate image and sliding preview.
      if(finish==='rose_gold'&&/data-metal-sheen="glossy-rose-gold"/.test(svg))return svg;
      const colours={matt_black:'#2c2d2e',brush_gold:'#ad9159',rose_gold:'#b5796e'};
      const coat=colours[finish];
      if(!coat)return svg;
      const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
      for(const p of doc.querySelectorAll('[data-profile-coat], [data-collar-angle]'))p.setAttribute('fill',coat);
      return new XMLSerializer().serializeToString(doc.documentElement);
    }
    renderRoomButton(){
      const fig=byId('wm-telescopic-preview');
      if(!fig)return;
      let button=byId('wm-telescopic-room-view');
      if(!button){
        button=document.createElement('button');
        button.type='button';button.id='wm-telescopic-room-view';
        button.className='wm-telescopic-small-action';
        button.textContent='Room view';
        button.setAttribute('aria-describedby','wm-telescopic-room-status');
        const status=document.createElement('span');
        status.id='wm-telescopic-room-status'; status.setAttribute('role','status');
        status.setAttribute('aria-live','polite');status.style.display='block';
        status.style.fontSize='.75rem';status.style.color='#334155';
        const controls=document.createElement('div');
        controls.style.textAlign='center';controls.style.margin='.25rem auto';
        controls.append(button,status);fig.append(controls);
        button.addEventListener('click',()=>this.openRoomView(button));
      }
      button.hidden=false;button.disabled=false;
    }
    async openRoomView(button){
      if(!this.current||!this.displayedSvg||!this.slideSvg||byId('wm-telescopic-motion')?.disabled)return;
      const captured=this.current;
      button.disabled=true;button.textContent='Loading room view…';
      text('wm-telescopic-room-status','');
      try{
        const room=await loadRoomModule();
        if(this.current!==captured||!this.displayedSvg||!this.slideSvg)return;
        const {s}=captured;
        await room.open(this.displayedSvg,{
          widthMm:s.width,heightMm:s.height,finish:s.finish,sceneBase:roomBase,
          closedSvg:this.slideSvg,initialOpen:this.slideOpen,
          note:'Illustrative room only. Glass, finish and fabric appearance may differ from actual samples.'
        });
      }catch{
        text('wm-telescopic-room-status','Room view is temporarily unavailable. The drawing and estimate are unchanged.');
      }finally{
        button.textContent='Room view';
        button.disabled=Boolean(byId('wm-telescopic-motion')?.disabled);
      }
    }
    showDrawing(svg){
      this.displayedSvg=svg;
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
        // Soft-start and soft-stop in both directions; retain the exact calculated endpoints.
        const values=[start,end].map(x=>x.toFixed(3)+' 0').join(';');
        for(const [name,value] of Object.entries({attributeName:'transform',type:'translate',values,dur:motionMs+'ms',begin:'0s',fill:'freeze',calcMode:'spline',keyTimes:'0;1',keySplines:'.83 0 .17 1'}))a.setAttribute(name,value);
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
      control.disabled=true;assign(byId('wm-telescopic-room-view'),'disabled',true);
      byId('wm-telescopic-motion-status')?.removeAttribute('data-error');
      text('wm-telescopic-motion-status',open?'Opening panels…':'Closing panels…');
      const done=()=>{
        if(motion.signal.aborted)return;
        this.slideOpen=open;
        control.disabled=false;assign(byId('wm-telescopic-room-view'),'disabled',false);
        this.setMotionControl(open,panels);
        control.setAttribute('aria-pressed',String(open));
        text('wm-telescopic-motion-status',measure?
          measure.side+' clear: '+decimals.format(Math.round(measure.mm))+' mm · '+measure.percent.toFixed(1)+'%':
          open?'Open position: sliding leaves stack beside the fixed panels.':'Closed position: the glass spans the opening.');
        if(document.visibilityState==='visible'&&window.matchMedia('(pointer: coarse)').matches&&typeof navigator.vibrate==='function'){
          try{navigator.vibrate(12);}catch{}
        }
      };
      image.addEventListener('load',()=>{this.setMotionControl(open,panels,true);this.settleTimer=setTimeout(done,reduce?0:motionMs);},{once:true,signal:motion.signal});
      image.addEventListener('error',()=>{control.disabled=false;assign(byId('wm-telescopic-room-view'),'disabled',false);byId('wm-telescopic-motion-status')?.setAttribute('data-error','true');text('wm-telescopic-motion-status','Movement preview could not load. Try again.');},{once:true,signal:motion.signal});
      this.showDrawing(new XMLSerializer().serializeToString(doc.documentElement));
    }
    serviceNote(area){
      return area==='outside_telangana'
        ? 'Delivery only. Your local installer fits it; we provide a fixing guide and support by video and phone. Freight is confirmed separately.'
        : (area==='hyderabad'?'Hyderabad':'Rest of Telangana')+' · Supply + fitting. Site preparation is separate.';
    }
    setMotionControl(open,panels,moving=false){
      const button=byId('wm-telescopic-motion');
      if(!button)return;
      button.classList.add('wm-telescopic-motion-surface');
      if(!moving){
        button.setAttribute('aria-label',open?'Tap drawing to close panels':'Tap drawing to open panels');
        button.setAttribute('aria-pressed',String(open));
      }
      button.removeAttribute('title');
      button.dataset.moving=String(moving);
      if(!this.slideSvg||!panels?.length){button.replaceChildren();return;}
      const root=new DOMParser().parseFromString(this.slideSvg,'image/svg+xml').documentElement;
      const box=(root.getAttribute('viewBox')||'').trim().split(/[,\s]+/).map(Number);
      if(box.length!==4||box.some(x=>!Number.isFinite(x))||box[2]<=0||box[3]<=0)return;
      const shown=new Set(), retained=new Set(), ns='http://www.w3.org/2000/svg';
      for(const panel of panels){
        if(panel.fixed||!panel.delta)continue;
        const rect=panel.node.querySelector(':scope > rect[data-profile-coat]');
        const y=Number(rect?.getAttribute('y')),height=Number(rect?.getAttribute('height'));
        if(!Number.isFinite(y)||!Number.isFinite(height)||height<=0)continue;
        const px=100*(panel.x+(open?panel.delta:0)+panel.width/2-box[0])/box[2];
        const py=100*(y+height*.12-box[1])/box[3];
        const direction=(moving?(open?panel.delta:-panel.delta):(open?-panel.delta:panel.delta))>0?1:-1;
        const key=Math.round(px*10)+':'+Math.round(py*10)+':'+direction;
        let hint=button.querySelector('[data-motion-ordinal="'+panel.ordinal+'"]');
        if(!hint){
          hint=document.createElement('span');
          hint.className='wm-telescopic-direction';
          hint.dataset.motionOrdinal=String(panel.ordinal);
          hint.setAttribute('aria-hidden','true');
          const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
          svg.setAttribute('viewBox','0 0 20 14');svg.setAttribute('aria-hidden','true');
          path.setAttribute('d','M2 7H17M12 2L17 7L12 12');
          path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');
          path.setAttribute('stroke-width','1.7');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
          svg.append(path);hint.append(svg);button.append(hint);
        }
        retained.add(hint);
        hint.style.left=Math.min(98,Math.max(2,px))+'%';
        hint.style.top=Math.min(98,Math.max(2,py))+'%';
        hint.style.setProperty('--wm-direction',String(direction));
        hint.style.opacity=(!moving&&shown.has(key))?'0':'1';
        shown.add(key);
      }
      for(const hint of button.querySelectorAll('.wm-telescopic-direction'))if(!retained.has(hint))hint.remove();
    }
    weightLabel(d,qty){
      const present=n=>Number.isFinite(n)&&n>0;
      const fmt=(a,b)=>decimals.format(a)+' kg per opening'+(qty>1&&present(b)?' · '+decimals.format(b)+' kg total':'');
      if(present(d.unitWeightKg))return fmt(d.unitWeightKg,d.totalWeightKg);
      if(present(d.knownUnitWeightKg))return 'Approx. '+fmt(d.knownUnitWeightKg,d.knownTotalWeightKg)+' (before fabric layer)';
      return 'To confirm';
    }
    addOnDetails(d,s){
      const entries=[];
      if(d.accentGlassLabel)entries.push({label:'Accent glass',value:d.accentGlassLabel});
      if(Number.isFinite(d.decorativeAmount)&&d.decorativeAmount>0)
        entries.push({label:'Decorative design',value:currency.format(d.decorativeAmount)+' included'});
      if(s.fabricMode&&s.fabricMode!=='none'){
        const zone=(this.fabricZones||[]).find(z=>z.panel===s.fabricPanel&&z.zone===s.fabricZone);
        const label=zone?.label||(s.fabricMode==='one-panel'?'Panel '+s.fabricPanel:byId('calc-fabric-mode')?.selectedOptions[0]?.textContent)||'Selected glass';
        const area=Number.isFinite(d.fabricGlassAreaSqft)&&d.fabricGlassAreaSqft>0?decimals.format(d.fabricGlassAreaSqft)+' sq ft':'';
        const amount=Number.isFinite(d.fabricGlassAmount)&&d.fabricGlassAmount>0?currency.format(d.fabricGlassAmount)+' included':'';
        entries.push({label:'Fabric glass',value:[d.fabricPatternLabel,label,area,amount].filter(Boolean).join(' · ')});
      }
      return entries;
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
      if(!c||!['budget','measured_quote'].includes(c.d.status)||!this.slideSvg||JSON.stringify(this.getSelection())!==c.key||
        (byId('calc-fabric-mode')?.value==='one-zone'&&!c.s.fabricZone))return null;
      const {s,d}=c;
      const selection=this.getCalculatorSelections();
      const measured=d.status==='measured_quote';
      const details=[
        {label:'Opening',value:s.width+' × '+s.height+' mm'},
        {label:'Quantity',value:String(s.qty)},
        {label:'Layout',value:d.configuration+' · '+selection.design},
        {label:'System',value:'Imported 16 × 45 mm telescopic system'},
        {label:'Finish',value:selection.color},
        {label:'Glass',value:d.glassLabel||selection.glass},
        ...this.addOnDetails(d,s),
        {label:'Track & fixing depth',value:d.trackCount+' tracks · '+d.fixingDepthMm+' mm'+(measured?' (indicative)':'')},
        {label:'Hardware',value:d.hardwareSummary||'Top-roller sliding hardware kit'},
        ...(!measured&&d.trackVerified===false&&d.quoteNote?[{label:'Track allowance',value:d.quoteNote}]:[]),
        {label:'Estimated weight',value:this.weightLabel(d,s.qty)},
        ...(measured?[{label:'Pricing',value:'Measured quote required. Track and fitting to be confirmed.'}]:[
          {label:'Supply',value:currency.format(d.supplyAmount)},
          {label:'Fitting',value:d.fittingAmount>0?currency.format(d.fittingAmount):'Not included'},
          {label:'Service',value:this.serviceNote(s.serviceArea)}
        ])
      ];
      const drawing=this.drawingData();
      const container=byId(this.containerId);
      const panelCount=d.layoutDecision?.panelCount||d.fabrication?.panels?.length;
      const productName=container?.dataset.defaultConfiguration===d.configuration?container.dataset.productName:
        (Number.isInteger(panelCount)&&panelCount>0?panelCount+'-Panel Telescopic Glass Partition':'Telescopic Glass Partition');
      return {productName,widthMm:s.width,heightMm:s.height,quantity:s.qty,amount:measured?null:d.priceBeforeGst.lineTotal,
        status:d.status,details,drawing,serviceScope:d.serviceScope,selection:s};
    }
    getCalculatorSelections(){
      const current=this.current;
      if(!current)return {};
      const s=current.s, label=id=>byId(id)?.selectedOptions[0]?.textContent||'';
      return {width:s.width,height:s.height,unit:'mm',numberOfWindows:s.qty,panelConfig:current.d.configuration,profile:'Imported 16 × 45 mm telescopic system',glass:current.d.glassLabel||label('calc-glass'),design:label('calc-design-preset'),color:label('calc-color'),scope:this.serviceNote(s.serviceArea)};
    }
    submitUserDetails(userDetails){
      if(this.isSubmittingEmail||!this.current||this.current.d.status!=='budget'||JSON.stringify(this.getSelection())!==JSON.stringify(this.current.s)||
        (byId('calc-fabric-mode')?.value==='one-zone'&&!this.current.s.fabricZone))return;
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
