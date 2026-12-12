// Produce a compact presentation-only elevation; keep the full source for PDFs.
window.woodenMaxCompactElevation = (source, width, height) => {
  try {
    const svg = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
    if (svg.localName !== 'svg') return source;
    const local = svg.querySelector(':scope > [data-window-frame]');
    const left = local ? Number(local.getAttribute('x')) : -Number(svg.getAttribute('data-model-minx'));
    const bottom = local ? Number(local.getAttribute('y')) + Number(local.getAttribute('height')) : Number(svg.getAttribute('data-model-maxy'));
    const w = local ? Number(local.getAttribute('width')) : width;
    const h = local ? Number(local.getAttribute('height')) : height;
    if ((!local && !svg.hasAttribute('data-model-minx')) || ![left,bottom,w,h].every(Number.isFinite) || w <= 0 || h <= 0) return source;
    const top = bottom-h;
    const edge = Math.min(w,h)*.028;
    // Clip out the plan/dimension zone without changing frame geometry.
    const ns = 'http://www.w3.org/2000/svg';
    const clip = svg.ownerDocument.createElementNS(ns, 'clipPath');
    clip.id = 'wm-display-elevation';
    const rect = svg.ownerDocument.createElementNS(ns, 'rect');
    const crop = [left-edge,top-edge,w+2*edge,h+2*edge];
    ['x','y','width','height'].forEach((key,i)=>rect.setAttribute(key,crop[i]));
    clip.append(rect);
    const group = svg.ownerDocument.createElementNS(ns, 'g');
    group.setAttribute('clip-path','url(#wm-display-elevation)');
    svg.querySelectorAll('text,foreignObject').forEach(node=>node.remove());
    for (const node of Array.from(svg.children)) {
      if (['title','desc','defs'].includes(node.localName)) continue;
      // Remove only the full-canvas background, not glass or profile fills.
      if (node.localName === 'rect' && !node.hasAttribute('x') && !node.hasAttribute('y')) node.remove();
      else group.append(node);
    }
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('viewBox',crop.join(' '));
    svg.append(clip,group);
    return new XMLSerializer().serializeToString(svg);
  } catch { return source; }
};

(() => {
  const slot = document.querySelector('[data-wm-mobile-calculator]');
  if (!slot) return;
  const calculator = document.getElementById(slot.dataset.wmMobileCalculator);
  if (!calculator || calculator.contains(slot)) return;
  const phone = matchMedia('(max-width: 767px)');
  const origin = document.createComment('desktop window calculator');
  calculator.before(origin);

  // Move the existing nodes, not copies: one form, one estimate, one set of
  // listeners, and unchanged anchor IDs. The legacy fallback travels with its host.
  const form = calculator.querySelector('.domal-live form, form#minimul-form');
  const drawing = calculator.querySelector('.wm-track-drawing, [data-four-track-layout], .minimul-preview');
  const amount = calculator.querySelector('.wm-package-amount');
  const presets = form?.querySelector('fieldset:has([data-size])');
  const presetOrigin = presets ? document.createComment('desktop presets') : null;
  if (presets) presets.before(presetOrigin);
  const previewRow = document.createElement('div');
  previewRow.className = 'wm-mobile-calc-preview';
  const marks = [drawing, amount].filter(Boolean).map(node => {
    const marker = document.createComment('desktop preview position');
    node.before(marker);
    return [node, marker];
  });

  const gallery = slot.closest('header[data-product-page-layout="gallery-first"], header.wm-track-hero');
  const cardDeck = gallery && presets ? document.createElement('section') : null;
  if (cardDeck) {
    cardDeck.className = 'wm-window-preset-deck';
    cardDeck.dataset.wmSizeDeck = calculator.id;
    cardDeck.setAttribute('aria-label', 'Configure a standard window size');
    gallery.after(cardDeck);
    cardDeck.hidden = true;
  }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const jump = (heading = false, animate = false) => {
    const target = heading ? calculator.querySelector('h2, h3') || calculator : calculator;
    if (heading) {
      if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
      target.focus({preventScroll:true});
    }
    target.scrollIntoView({block:'start',behavior:animate && !reducedMotion.matches ? 'smooth' : 'instant'});
  };
  window.woodenMaxFocusCalculator = () => jump(true);

  const finder = document.createElement('button');
  finder.type = 'button';
  finder.className = 'wm-floating-calculator-finder';
  finder.textContent = 'Calculator Finder';
  finder.setAttribute('aria-controls',calculator.id);
  finder.hidden = true;
  document.body.append(finder);
  document.body.classList.add('wm-finder-ready');
  document.addEventListener('click', event => {
    const card = event.target.closest?.('.villa-card, .wm-live-window-packages .wm-std-pkg-card:not([hidden])');
    if (!card || event.target.closest('button, a, input, select, summary')) return;
    card.querySelector('.minimul-size[data-villa-card]:not(:disabled), .wm-live-configure-card')?.click();
  });
  finder.addEventListener('click', () => { jump(true, true); updateFinder(); });
  let finderFrame = 0;
  function updateFinder() {
    if (finderFrame) return;
    finderFrame = requestAnimationFrame(() => {
      finderFrame = 0;
      const rect = calculator.getBoundingClientRect();
      finder.hidden = !phone.matches || !slot.contains(calculator) || !rect.height || rect.bottom > 0;
    });
  }
  window.addEventListener('scroll',updateFinder,{passive:true});
  window.addEventListener('resize',updateFinder,{passive:true});
  if ('ResizeObserver' in window) new ResizeObserver(updateFinder).observe(calculator);

  const sync = () => {
    updateFinder();
    if (phone.matches) {
      if (slot.contains(calculator)) return;
      slot.hidden = false;
      slot.append(calculator);
      if (form && drawing) {
        form.before(previewRow);
        for (const [node] of marks) previewRow.append(node);
        if (cardDeck) {
          cardDeck.hidden = false;
          cardDeck.append(presets);
        } else if (presets) {
          const end = calculator.querySelector(".wm-installation-accordion, .wm-track-actions");
          if (end) (calculator.querySelector(".wm-installation-accordion") || end).after(presets);
          else form.append(presets);
        }
      }
    } else if (slot.contains(calculator)) {
      for (const [node, marker] of marks) marker.after(node);
      previewRow.remove();
      if (presets) presetOrigin.after(presets);
      if (cardDeck) cardDeck.hidden = true;
      origin.after(calculator);
      slot.hidden = true;
    }
  };
  sync();
  if (phone.addEventListener) phone.addEventListener('change', sync);
  else phone.addListener(sync);
})();
