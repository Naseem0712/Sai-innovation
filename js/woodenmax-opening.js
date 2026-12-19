/* Public operation preview. Static drawings and quote images remain separate. */
(() => {
  'use strict';
  if (window.WoodenMaxOpening) return;
  const NS='http://www.w3.org/2000/svg';
  const STAGES=new WeakMap();
  const allowed=new Set(('svg g defs title desc rect path line polyline polygon circle ellipse text tspan marker pattern clipPath linearGradient radialGradient stop mask use').split(' '));
  const attrs=new Set(('id width height viewBox preserveAspectRatio x y x1 x2 y1 y2 fx fy cx cy r rx ry points d fill fill-rule fill-opacity stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset clip-rule clip-path opacity transform vector-effect font-size font-family font-weight text-anchor dominant-baseline marker-start marker-end marker-mid markerWidth markerHeight markerUnits orient refX refY patternUnits patternContentUnits patternTransform gradientTransform gradientUnits offset stop-color stop-opacity visibility pointer-events role href').split(' '));
  let serial=0,loading;
  const unique=()=> 'wm-operable-'+(++serial)+'-';
  function safeSvg(raw) {
    if(typeof raw!=='string'||raw.length>500000||!/<svg\b/.test(raw)||/<!DOCTYPE|<!ENTITY/i.test(raw)) return null;
    const src=new DOMParser().parseFromString(raw,'image/svg+xml').documentElement;
    if(src.localName!=='svg'||src.namespaceURI!==NS) return null;
    const root= document.createElementNS(NS,'svg');const ids=new Map(),prefix=unique();
    for(const el of [src,...src.querySelectorAll('[id]')]) {
      const id=el.getAttribute('id');
      if(id && /^[\w.-]+$/.test(id) && !ids.has(id)) ids.set(id,prefix+ids.size);
    }
    function copy(from,to) {
      for(const a of from.attributes) {
        const key=a.localName,v=a.value.trim();
        if(a.namespaceURI && !(key==='href'&&a.namespaceURI==='http://www.w3.org/1999/xlink')) continue;
        if(key==='id') { if(ids.has(v)) to.id=ids.get(v);continue; }
        if(!attrs.has(key)&&!/^aria-[a-z-]+$|^data-[a-z\d-]+$/.test(key)) continue;
        if(key==='href') {
          if(/^#[\w.-]+$/.test(v) && ids.has(v.slice(1))) to.setAttribute('href','#'+ids.get(v.slice(1)));
          continue;
        }
        if(/url\s*\(/i.test(v)||['clip-path','marker-start','marker-mid','marker-end'].includes(key)){
          const local=/^url\(\s*#([\w.-]+)\s*\)$/.exec(v);
          if(local&&ids.has(local[1])) to.setAttribute(key,'url(#'+ids.get(local[1])+')');
          continue;
        }
        if(['fill','stroke','stop-color'].includes(key)&&!(/^(?:none|transparent|currentColor|[a-z]{1,32}|#[a-f\d]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(v)))continue;
        to.setAttribute(key,v);
      }
      for(const n of from.childNodes) {
        if(n.nodeType===3) {
          if(['text','tspan','title','desc'].includes(from.localName))to.append(document.createTextNode(n.textContent));
        } else if(n.nodeType===1 && n.namespaceURI===NS && allowed.has(n.localName)){
          const dest=document.createElementNS(NS,n.localName);copy(n,dest);to.append(dest);
        }
      }
    }
    copy(src,root);
    if(!root.hasAttribute('viewBox'))return null;
    return root;
  }
  function load() {
    return loading ||= import('/js/woodenmax-opening-motion.js?v=20261219-compact-motion').then(()=>window.CutListSlideDemo)
      .catch(()=>{loading=null;return null});
  }
  function create(image) {
    const section=document.createElement('div');section.className='wm-opening';section.hidden=true;
    const box=document.createElement('div');box.className='wm-opening-drawing';box.setAttribute('data-wm-compact-opening','');
    const footer=document.createElement('div');footer.className='wm-opening-bar';footer.hidden=true;
    const button=document.createElement('button');button.type='button';button.className='wm-opening-button';
    const note=document.createElement('output');note.className='wm-opening-status';note.setAttribute('aria-live','off');
    box.id=unique()+'drawing';button.setAttribute('aria-controls',box.id);
    footer.append(note,button);
    section.append(box,footer);
    image.after(section);
    const stage={section,box,button,note,footer,raw:null,request:0,bound:false};
    STAGES.set(image,stage);
    return stage;
  }
  function pending(image) {
    const stage=STAGES.get(image);
    if(!stage)return false;
    stage.request++;
    if(stage.section.hidden)return false;
    stage.box.dataset.lensActive='1';
    stage.section.dataset.pending='1';
    return true;
  }
  async function mount(image,raw) {
    if(!image?.parentElement)return false;
    let stage=STAGES.get(image);
    if(!raw||!/(data-sliding-demo|data-pivot-layout)=/.test(raw)) {
      if(stage){stage.request++;stage.section.hidden=true;stage.raw=null;}
      image.classList.remove('wm-opening-replaced');
      return false;
    }
    if(!stage)stage=create(image);
    const id=++stage.request;
    const motion=await load();
    if(id!==stage.request||!image.isConnected||!motion)return false;
    if(stage.raw!==raw){
      const svg=safeSvg(raw);
      if(!svg||!motion.read(svg))return mount(image,null);
      svg.setAttribute('role','img');
      svg.setAttribute('aria-label',image.alt||'Product operation preview');
      stage.box.replaceChildren(svg);stage.raw=raw;
    }
    if(!stage.bound) {
      motion.bind(stage.box,stage.button,stage.note,()=>stage.box.dataset.lensActive!=='1');
      stage.bound=true;
    }
    stage.box.dataset.lensActive='0';
    delete stage.section.dataset.pending;
    image.classList.add('wm-opening-replaced');
    stage.section.hidden=false;
    return true;
  }
  const css=document.createElement('style');
  css.textContent='.wm-opening[hidden],.wm-opening-bar[hidden],img.wm-opening-replaced{display:none!important}.wm-opening{display:block;width:100%;min-width:0;color:#1e3543}.wm-opening-drawing{height:auto;max-width:100%;min-width:0}.wm-opening-drawing>svg{display:block;width:100%;max-width:100%;height:auto;max-height:440px}.wm-opening-drawing.slide-demo-ready{cursor:pointer}.wm-opening-bar{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:.35rem;margin:.12rem 0 .08rem}.wm-opening-button[hidden]{display:none!important}.wm-opening-drawing:focus-visible{outline:2px solid #0b6193;outline-offset:2px;border-radius:.25rem}.wm-opening-button{cursor:pointer;min-height:40px;padding:.22rem .55rem;line-height:1.1;border:1px solid #637d81;border-radius:.45rem;background:#fff;color:#183c47;font-weight:650}.wm-opening-status{font-size:.8rem;color:inherit}.wm-opening[data-pending] .wm-opening-drawing{opacity:.88}';
  document.head.append(css);
  window.WoodenMaxOpening={mount,pending};
})();
