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

  const sync = () => {
    if (phone.matches) {
      if (slot.contains(calculator)) return;
      slot.hidden = false;
      slot.append(calculator);
      if (form && drawing) {
        form.before(previewRow);
        for (const [node] of marks) previewRow.append(node);
        if (presets) {
          const end = calculator.querySelector(".wm-installation-accordion, .wm-track-actions");
          if (end) (calculator.querySelector(".wm-installation-accordion") || end).after(presets);
          else form.append(presets);
        }
      }
    } else if (slot.contains(calculator)) {
      for (const [node, marker] of marks) marker.after(node);
      previewRow.remove();
      if (presets) presetOrigin.after(presets);
      origin.after(calculator);
      slot.hidden = true;
    }
  };
  sync();
  if (phone.addEventListener) phone.addEventListener('change', sync);
  else phone.addListener(sync);
})();
