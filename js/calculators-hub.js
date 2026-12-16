/* Reuse the canonical product document. Never duplicate its form, pricing or quote scripts. */
(() => {
  'use strict';
  const stage = document.querySelector('#calculator-stage');
  const container = document.querySelector('#wm-hub-frame');
  const heading = document.querySelector('#calculator-stage-title');
  const status = document.querySelector('#wm-hub-status');
  const original = document.querySelector('#wm-hub-original');
  const close = document.querySelector('#wm-hub-close');
  if (!stage || !container || !heading || !status || !original || !close) return;

  // Only authored links are allowed. No arbitrary path/query can be supplied by a visitor.
  const inputs = [...document.querySelectorAll('a[data-hub-calculator][data-hub-title]')].flatMap(link => {
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || !/^\/products\/(aluminium-windows|iron-gates)\/[a-z0-9-]+$/.test(url.pathname) ||
      !/^#[a-z0-9-]+$/.test(url.hash) || url.search || !link.dataset.hubTitle) return [];
    return [{link, url, title:link.dataset.hubTitle}];
  });
  const pathKey = path => path.replace(/\/$/,'').replace(/\.html$/,'');
  const catalog = new Map(inputs.map(item => [pathKey(item.url.pathname), item]));
  let frame, active, returnLink, timer;
  const sameOrigin = url => url.origin === location.origin;

  // Keep the native quote panel/lead dialog and mobile size presets available.
  // Other branches are hidden, not removed: pattern/photo sources still resolve for quote details.
  const presentation = `
    html[data-wm-hub-child] { scroll-padding-top:0!important; }
    html[data-wm-hub-child] body { padding-top:0!important; margin:0; }
    html[data-wm-hub-child] [data-wm-hub-branch] {
      box-sizing:border-box; display:block!important; width:100%!important; max-width:none!important;
      min-height:0!important; margin:0!important; padding:0!important;
      background:none!important; position:static!important;
    }
    html[data-wm-hub-child] [data-wm-hub-branch] > :not([data-wm-hub-branch],[data-wm-hub-keep],script,style,link,template,#calcBottomSheet,#calcFormModal,#wmGlobalQuoteCart,#calcPrintStage,[data-calc-mobile-ux-scaffold="cart"],[role="dialog"],[role="status"],.calc-toast,.calc-sticky-bar,.wm-global-quote-cart) {
      display:none!important;
    }
    html[data-wm-hub-child] [data-wm-hub-keep] { scroll-margin-top:0!important; }
  `;
  function revealRegion(doc, selection) {
    const target=doc.getElementById(selection.url.hash.slice(1));
    if (!target || !target.querySelector('form')) return false;
    // Product builds may move the calculator and its size cards on orientation changes.
    for (const el of doc.querySelectorAll('[data-wm-hub-branch],[data-wm-hub-keep]')) {
      el.removeAttribute('data-wm-hub-branch');
      el.removeAttribute('data-wm-hub-keep');
    }
    const deck = [...doc.querySelectorAll('[data-wm-size-deck]')].find(n => n.dataset.wmSizeDeck === target.id);
    for (const root of [target, deck].filter(Boolean)) {
      root.dataset.wmHubKeep = '';
      for (let p=root.parentElement; p && p!==doc.documentElement; p=p.parentElement) p.dataset.wmHubBranch='';
    }
    if (!doc.getElementById('wm-hub-embed-style')) {
      const style=doc.createElement('style');
      style.id='wm-hub-embed-style';
      style.textContent=presentation;
      doc.head.append(style);
    }
    doc.documentElement.dataset.wmHubChild='';
    return true;
  }

  function showSelection(item) {
    active = item;
    heading.textContent = item.title;
    original.href = item.url.href;
    for (const {link} of inputs) link.removeAttribute('aria-current');
    item.link.setAttribute('aria-current','true');
  }
  function fallback(message) {
    clearTimeout(timer);
    frame?.remove();
    frame=undefined;
    status.textContent=message+' Use “Open original product calculator” to continue.';
    stage.removeAttribute('aria-busy');
  }
  function ready(candidate) {
    if (candidate!==frame) return;
    try {
      const doc=candidate.contentDocument;
      const actual=new URL(candidate.contentWindow.location.href);
      if (actual.href==='about:blank') return;
      const item=sameOrigin(actual) && catalog.get(pathKey(actual.pathname));
      if (!doc || !item || !revealRegion(doc,item)) {
        fallback('The embedded calculator couldn’t load.');
        return;
      }
      if (item!==active) showSelection(item);
      clearTimeout(timer);
      status.textContent='';
      stage.removeAttribute('aria-busy');
      candidate.removeAttribute('data-loading');
      const child=candidate.contentWindow;
      child.scrollTo(0,0);
      child.addEventListener('resize',() => child.requestAnimationFrame(() => {
        if (candidate===frame) revealRegion(doc,item);
      }));
      const nativeDialogs=[...doc.querySelectorAll('#calcBottomSheet,#calcFormModal')];
      const quoteFocus=()=>{
        if (candidate!==frame || !nativeDialogs.some(d=>d.getAttribute('aria-hidden')==='false')) return;
        const nav=document.querySelector('#wmNavbar');
        const safeTop=Math.max(0,nav?.getBoundingClientRect().bottom||0)+8;
        const box=candidate.getBoundingClientRect();
        if(box.top<safeTop || box.bottom>window.innerHeight) {
          window.scrollBy({top:box.top-safeTop,behavior:'instant'});
        }
      };
      // A quote dialog is positioned against the embedded viewport. Scroll the
      // frame out from underneath the parent site's sticky navigation.
      const dialogObserver=new MutationObserver(()=>{
        window.requestAnimationFrame(quoteFocus);
      });
      for(const dialog of nativeDialogs)dialogObserver.observe(dialog,{attributes:true,attributeFilter:['aria-hidden']});
    } catch (_) {
      fallback('The embedded calculator couldn’t load.');
    }
  }
  function open(item) {
    if (active===item && frame) {
      stage.scrollIntoView({block:'start'});
      heading.focus({preventScroll:true});
      return;
    }
    returnLink=item.link;
    showSelection(item);
    stage.hidden=false;
    stage.setAttribute('aria-busy','true');
    status.textContent='Loading the original product calculator…';
    clearTimeout(timer);
    const next=document.createElement('iframe');
    next.title=item.title+' calculator and design preview';
    next.dataset.loading='';
    const url=new URL(item.url.href);
    url.searchParams.set('wm_source','calculator_hub');
    next.addEventListener('load',()=>ready(next));
    const start=()=>{if(next===frame)fallback('The embedded calculator is taking too long.');};
    timer=setTimeout(start,15000);
    frame=next;
    next.src=url.href;
    container.replaceChildren(next);
    stage.scrollIntoView({block:'start'});
    heading.focus({preventScroll:true});
    if (typeof window.gtag==='function') window.gtag('event','calculator_hub_open',{product_slug:item.link.dataset.hubCalculator});
  }
  close.addEventListener('click',()=>{
    clearTimeout(timer);
    container.replaceChildren();
    frame=undefined;
    active?.link.removeAttribute('aria-current');
    active=undefined;
    stage.hidden=true;
    stage.removeAttribute('aria-busy');
    returnLink?.focus();
  });
  for (const item of inputs) {
    item.link.addEventListener('click',e=>{
      if (e.defaultPrevented || e.button!==0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      open(item);
    });
  }
})();
