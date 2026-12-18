/* Operation-only elevation. The calculator stays the source of layout and pricing. */
(function (root) {
  'use strict';
  function drawing(widthFt, areaSqft, quote, depthMm) {
    const w = Math.round(widthFt * 304.8), h = Math.round(areaSqft / widthFt * 304.8);
    const count = quote?.doorCount;
    const match = /^(\d+)\+(\d+)$/.exec(quote?.panelConfig || '');
    const left = match ? Number(match[1]) : Math.floor(count / 2);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 200 || h < 200 ||
        !Number.isInteger(count) || count < 2 || count > 24 ||
        (match && left + Number(match[2]) !== count)) return '';
    const scale = Math.min(540 / w, 300 / h), width = w * scale, height = h * scale;
    const x = (600 - width) / 2, y = Math.max(36, width / count * .19 + 12), base = y + height;
    const plan = base + 45, rail = Math.max(2, Math.min(7, 50 * scale));
    const finish = quote.colorKey === 'wooden' ? '#775339' : quote.colorKey === 'texture' ? '#344247' : '#8c9595';
    const glazing = /frost|flut/i.test(quote.glassKey) ? '#dce6e3' : /grey|gray|tint/i.test(quote.glassKey) ? '#bdc9cd' : '#dcecef';
    // Profile model labels are not section-depth measurements. Only use
    // documented depth explicitly supplied by the selected product data.
    const depth = Number(depthMm);
    const showDepth = Number.isFinite(depth) && depth > 0 && depth < w/count && depth < h;
    const section = showDepth ?
      ` data-motion-depth="${(depth*scale).toFixed(5)}" data-motion-frame="${finish}" data-motion-bounds="${y+2} ${base-2}"` : '';
    const rows=[], leaves=[];
    for (let i=0;i<count;i++) {
      const a=i*w/count, b=(i+1)*w/count, l=x+a*scale, r=x+b*scale;
      const id='fold-'+i, bank=i<left?'L':'R';
      rows.push([id,a,b,bank].join(' '));
      leaves.push(`<g data-motion-part="${id}"${section}><rect x="${l+.4}" y="${y+2}" width="${r-l-.8}" height="${height-4}" fill="${finish}" stroke="#263238" stroke-width="1"/><rect x="${l+rail}" y="${y+rail+3}" width="${Math.max(1,r-l-2*rail)}" height="${height-2*rail-6}" fill="${glazing}" stroke="#263238" stroke-width=".8"/><path d="M${bank==='L'?r-rail-4:l+rail+4},${y+height*.49}v11" fill="none" stroke="#23353b" stroke-width="1.4" stroke-linecap="round"/></g>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 ${plan+29}" data-sliding-demo="fold ${x} ${scale} 0 ${w} ${base}" data-fold-layout="${rows.join('|')}" data-fold-plan-y="${plan}"><title>${w} by ${h} mm aluminium folding operation preview</title><rect width="100%" height="100%" fill="#f8fbfa"/><path d="M${x-3},${base+2}V${y-4}H${x+width+3}V${base+2}" stroke="${finish}" stroke-width="3" fill="none"/>${leaves.join('')}<path d="M${x-3},${base+2}H${x+width+3}" stroke="${finish}" stroke-width="3" fill="none"/><text x="300" y="${base+23}" text-anchor="middle" font-family="sans-serif" font-size="13" fill="#24363e">${w} × ${h} mm · ${left} + ${count-left} leaves</text></svg>`;
  }
  const estimates = new WeakMap();
  function getEstimate(calc, row) {
    const estimate = calc && estimates.get(calc);
    if (!estimate) return null;
    if (row) {
      const width = Number(row.widthMm), height = Number(row.heightMm);
      if (!Number.isFinite(width) || !Number.isFinite(height) ||
          Math.abs(width - estimate.widthMm) > 1 || Math.abs(height - estimate.heightMm) > 1) return null;
    }
    return estimate;
  }
  function update(widthFt, areaSqft, quote) {
    const anchor = root.document?.getElementById('calc-panel-config-group');
    if (!anchor) return;
    let box = root.document.getElementById('wm-aluminium-fold-operation');
    const scope = anchor.closest('.price-calculator-container');
    const profile = scope?.querySelector('#calc-profile');
    const depth = profile ? profile.selectedOptions[0]?.dataset.profileDepthMm :
      scope?.dataset.profileDepthMm;
    const svg = drawing(widthFt, areaSqft, quote, depth);
    if (scope) {
      estimates.delete(scope);
      if (svg) {
        const widthMm = Math.round(widthFt * 304.8), heightMm = Math.round(areaSqft / widthFt * 304.8);
        const staticSvg = svg.replace(/ data-(?:sliding-demo|fold-[\w-]+|motion-[\w-]+)="[^"]*"/g, '');
        const details = [
          {label:'System type',value:'Aluminium folding'},
          {label:'Folding configuration',value:quote.panelLabel || quote.panelConfig},
          {label:'Layout panel width',value:Math.round(widthMm / quote.doorCount) + ' mm nominal'},
          {label:'Area per unit',value:areaSqft.toFixed(2) + ' sq ft'},
          {label:'Assembly weight',value:'To be confirmed after section and glazing selection'}
        ];
        [['#calc-profile','Profile system'],['#calc-glass','Glass'],['#calc-color','Exterior finish']].forEach(([id,label]) => {
          const value = scope.querySelector(id)?.selectedOptions[0]?.textContent.trim();
          if (value) details.push({label,value});
        });
        if (svg.includes('data-motion-depth=')) details.push({label:'Section depth',value:depth + ' mm'});
        const bytes = new TextEncoder().encode(staticSvg);
        estimates.set(scope, {widthMm,heightMm,details,drawing:'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...bytes))});
      }
    }
    if (!box && !svg) return;
    if (!box) {
      box=root.document.createElement('figure');
      box.id='wm-aluminium-fold-operation';
      box.style.cssText='margin:.65rem 0;max-width:100%';
      const img=root.document.createElement('img');
      img.alt='Aluminium folding panel layout';
      img.style.cssText='display:block;width:100%;height:auto;border-radius:8px';
      const caption=root.document.createElement('figcaption');

      caption.style.cssText='font-size:.82rem;margin-top:.35rem';
      box.append(img,caption);
      anchor.after(box);
    }
    if (box.closedArtwork === svg) return;
    box.closedArtwork=svg;
    box.querySelector('figcaption').textContent = svg.includes('data-motion-depth=') ?
      'Folding operation preview · nominal profile depth shown; final clearances are site verified.' :
      'Folding operation preview · profile depth not shown; confirm the section and final clearances before ordering.';
    const img=box.querySelector('img');
    box.hidden=!svg;
    if (svg) img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    else img.removeAttribute('src');
    root.WoodenMaxOpening?.mount(img,svg||null);
  }
  root.WoodenMaxAluminiumFold={update,drawing,getEstimate};
  if(typeof module!=='undefined')module.exports={drawing};
})(typeof window==='undefined'?globalThis:window);
