/* Keep the edited control in view while a mobile calculator redraws above it. */
(() => {
  'use strict';
  if (window.WMCalculatorViewport) return;
  window.WMCalculatorViewport = true;
  const html = document.documentElement;
  const phone = matchMedia('(max-width: 767px)');
  const roots = '.domal-live,.wm-villa-minimul,[data-iron-configurator],[data-grill-calculator],#gate-configurator,.price-calculator-container,.catalog-calc-section';
  const controls = 'input:not([type=hidden]),select,textarea,button:not([data-add-estimate]):not([data-window-quote])';
  const vv = window.visualViewport;
  const sheet = document.createElement('style');
  sheet.textContent = `@media(max-width:767px){
    html.wm-calc-anchor{overflow-anchor:none}
    :is(${roots}) :is(input:not([type=checkbox]):not([type=radio]):not([type=range]),select,textarea){font-size:max(16px,1rem)!important}
    html.wm-calc-keyboard :is(#calcStickyBar,.wm-global-quote-cart,.wm-floating-calculator-finder,.floating-calc-button){visibility:hidden!important;pointer-events:none!important}
  }`;
  document.head.append(sheet);

  let anchor = null, root = null, observer = null, resize = null, pending = 0, expires, baseline = 0, pointer, last, keyboard = false;
  const topOf = el => el.getBoundingClientRect().top;
  const viewport = () => {
    const top = vv?.offsetTop || 0;
    return {top, height:vv?.height || window.innerHeight};
  };
  const position = () => window.scrollY;
  const typing = el => el?.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=color]):not([type=hidden])');
  const editing = () => typing(document.activeElement) && !!document.activeElement.closest(roots);
  function updateKeyboard() {
    const v = viewport();
    if (!editing() && !keyboard) baseline = v.height;
    const opened = phone.matches && (!!keyboard || editing()) && (baseline - v.height > 100);
    if (keyboard !== opened) {
      keyboard = opened;
      html.classList.toggle('wm-calc-keyboard', opened);
    }
  }
  function release() {
    if (pending) cancelAnimationFrame(pending);
    pending = 0;
    clearTimeout(expires);
    observer?.disconnect(); resize?.disconnect();
    observer = resize = anchor = root = last = null;
    html.classList.remove('wm-calc-anchor');
  }
  function check() {
    pending = 0;
    updateKeyboard();
    if (!anchor?.isConnected || !phone.matches) { release(); return; }
    // Never counteract pinch-zoom, a user scroll, or scrolling inside a menu.
    if (vv && Math.abs(vv.scale - 1) > .015) { release(); return; }
    const v = viewport();
    const r = anchor.getBoundingClientRect();
    if (r.height < 1) { release(); return; }
    const y = position();
    const docY = r.top + y;
    const shift = docY - last.docY;
    const viewportChanged = Math.abs(last.height - v.height) > 4 || Math.abs(last.viewportTop - v.top) > 2;
    let correction = 0;
    const closing = last.keyboard && !keyboard && viewportChanged;
    if (closing) {
      correction = (r.top - v.top) - (last.top - last.viewportTop);
    } else if (Math.abs(shift) > 1 && !viewportChanged) {
      // When the browser has already compensated for the layout shift, this
      // is zero. Otherwise keep the same field at the same screen position.
      correction = r.top - last.top;
    }
    if (typing(anchor) && (document.activeElement === anchor || viewportChanged)) {
      const nav = document.querySelector('.wm-navbar,.navbar');
      const navBottom = nav?.getBoundingClientRect().bottom || 0;
      const safeTop = Math.max(v.top, navBottom) + 8;
      const safeBottom = v.top + v.height - 16;
      if (safeBottom > safeTop + r.height) {
        if (r.bottom - correction > safeBottom) correction = r.bottom - safeBottom;
        else if (r.top - correction < safeTop) correction = r.top - safeTop;
      }
    }
    if (Math.abs(correction) > 1 && (Math.abs(shift) > 1 || viewportChanged || keyboard)) {
      window.scrollBy({top:correction,left:0,behavior:'instant'});
    }
    last = {top:topOf(anchor),docY:topOf(anchor)+position(),height:v.height,viewportTop:v.top,keyboard};
  }
  function queue() { if (!pending) pending = requestAnimationFrame(check); }
  function arm(el) {
    if (!phone.matches || !el) return;
    const calc = el.closest(roots);
    if (!calc || el.closest('a,[data-wm-size-deck],#calcBottomSheet,#calcFormModal')) return;
    if (el !== anchor) {
      release();
      anchor = el; root = calc;
      const v = viewport(), y = topOf(el);
      last = {top:y,docY:y+position(),height:v.height,viewportTop:v.top,keyboard};
      html.classList.add('wm-calc-anchor');
      observer = new MutationObserver(queue);
      observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','style','src','class']});
      if (window.ResizeObserver) {
        resize = new ResizeObserver(queue);
        resize.observe(root);
        resize.observe(el);
      }
    }
    clearTimeout(expires);
    expires = setTimeout(() => { if (editing() && document.activeElement === anchor) arm(anchor); else release(); }, 45000);
  }
  baseline = viewport().height;
  document.addEventListener('pointerdown',e=>{
    if (!phone.matches) return;
    pointer = {id:e.pointerId,x:e.clientX,y:e.clientY};
    const el = e.target?.closest?.(controls);
    if (el?.closest(roots)) arm(el); else release();
  },true);
  document.addEventListener('pointermove',e=>{
    if (pointer?.id===e.pointerId && Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>12) { pointer=null; release(); }
  },{capture:true,passive:true});
  document.addEventListener('pointerup',()=>{pointer=null;},true);
  document.addEventListener('pointercancel',()=>{pointer=null;release();},true);
  window.addEventListener('wheel',release,{passive:true});
  window.addEventListener('touchmove',e=>{if(e.touches.length>1||pointer)release();},{passive:true});
  document.addEventListener('focusin',e=>{
    if (!phone.matches) return;
    const el=e.target?.closest?.(controls);
    if (el?.closest(roots)) { arm(el); queue(); }
  },true);
  document.addEventListener('focusout',()=>requestAnimationFrame(updateKeyboard),true);
  for (const type of ['input','change']) document.addEventListener(type,e=>{
    if (!anchor && e.isTrusted && e.target?.matches?.(controls)) arm(e.target);
    if (e.target===anchor) queue();
  },true);
  vv?.addEventListener('resize',queue);
  vv?.addEventListener('scroll',()=>{
    if (anchor && Math.abs((vv.offsetTop || 0) - last.viewportTop)>2) queue();
  });
  phone.addEventListener?.('change',()=>{release(); updateKeyboard();});
})();
