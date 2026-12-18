(() => {
  'use strict';
  // Match the folding-privacy finish chips for the four shared colours.
  // Keep the real RAL 7035 Light Grey sample, not the gate's bare-metal chip.
  const shades = [
    ['SN25AN', 'RAL 9005 (Jet Black)', '#282a2d'],
    ['SP18AN', 'RAL 7016 (Anthracite Grey)', '#4b5057'],
    ['SDA53N', 'Champagne (Champagne Beige)', '#9e8967'],
    ['SC18AN', 'RAL 9016 (Traffic White)', '#edece7'],
    ['SP12AN', 'RAL 7035 (Light Grey)', '#cdd3d1']
  ];
  const selected = (id) => {
    const [code, suffix] = String(id || '').split('__');
    const chip = shades.find(row => row[0] === code);
    return chip && ['s','t'].includes(suffix)
      ? {id: code+'__'+suffix, code, name:chip[1], hex:chip[2], texture:suffix === 't',
         label:code+' · '+chip[1]+' · '+(suffix === 't' ? 'Textured matt' : 'Smooth matt')}
      : null;
  };
  const edge = (hex) => '#' + hex.slice(1).match(/../g).map(v => Math.round(parseInt(v,16)*.61).toString(16).padStart(2,'0')).join('');
  // Paint only profile strokes or explicitly marked powder faces. Glass, mesh,
  // plan geometry, dimensions and all fitting positions stay as returned.
  const tint = (svg, shade) => {
    if (!shade || !/^\s*<svg[\s>]/.test(svg || '')) return svg;
    const ink = edge(shade.hex);
    let painted = false;
    const stroke = shade.texture ? 'url(#wmCatalogueGrain)' : ink;
    const drawing = svg.replace(/<(?:rect|path|line|polyline|polygon)\b[^>]*>/g, tag => {
      if (/\bdata-powder-face="/.test(tag)) {
        painted = true;
        return tag.replace(/(\sfill=")[^"]+/, '$1'+(shade.texture ? 'url(#wmCatalogueFaceGrain)' : shade.hex));
      }
      if (/\bdata-colour-profile=""|\bdata-window-frame=""/.test(tag)) {
        painted = true;
        return tag.replace(/(\sstroke=")[^"]+/, '$1'+stroke);
      }
      if (/\b(?:data-powder-face-grain|data-role|stroke-dasharray|marker-end|marker-start)=/.test(tag)) return tag;
      if (/\bfill="none"/.test(tag) || /^<line\b/.test(tag)) {
        return tag.replace(/(\sstroke=")(#111111|#052c54)(?=")/, (_,prefix) => { painted=true; return prefix+stroke; });
      }
      return tag;
    });
    if (!shade.texture || !painted) return drawing;
    const grain = [[2,4,.65],[5.5,11,.9],[7,3,.4],[9,7,.56],[12,12,.52],[13,4,.72],
      [14.7,9,.5],[18,2,.64],[19,14,.8],[21,7,.6],[22,3,.4],[23,11,.61]]
      .map(([cx,cy,r],i) => '<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="'+
        (i%3 === 0 ? '#fff' : '#000')+'" opacity=".25"/>').join('');
    const pattern = (id,fill) => '<pattern id="'+id+'" width="24" height="16" patternUnits="userSpaceOnUse">'+
      '<rect width="24" height="16" fill="'+fill+'"/>'+grain+'</pattern>';
    return drawing.replace(/(<svg\b[^>]*>)/, '$1<defs>'+pattern('wmCatalogueGrain',ink)+
      pattern('wmCatalogueFaceGrain',shade.hex)+'</defs>');
  };
  function mount(form, anchor, onChange) {
    if (!document.head.querySelector('#wm-window-finish-swatch-style')) {
      const style = document.createElement('style');
      style.id = 'wm-window-finish-swatch-style';
      style.textContent = '.wm-finish-chips{box-sizing:border-box; grid-column:1/-1; min-width:0; margin:.4rem 0; padding:.4rem .55rem .55rem; border:1px solid #deded6; border-radius:.5rem;color:#273230;text-align:left}.wm-finish-chips legend{padding:0 .24rem;font-weight:600}.wm-finish-chip-row{display:flex;flex-wrap:wrap;gap:0 .1rem}.wm-finish-chips button.wm-finish-chip{display:inline-grid;position:relative;place-items:center;min-width:44px;min-height:44px;margin:0;padding:3px;cursor:pointer;background:#fff;border:1px solid #d0d4cf;border-radius:6px}.wm-finish-chip span{box-sizing:border-box;width:36px;height:36px;border-radius:4px;border:1px solid #909793;background:var(--wm-chip);display:block}.wm-finish-chips[data-texture="true"] .wm-finish-chip span{background-image:radial-gradient(circle at 13% 33%,#1112 .5px,transparent 1.1px),radial-gradient(circle at 71% 19%,#fff5 .5px,transparent .9px),radial-gradient(circle at 79% 64%,#1113 .5px,transparent .9px),radial-gradient(circle at 39% 75%,#fff5 .4px,transparent .8px),radial-gradient(circle at 49% 22%,#1113 .4px,transparent .8px);background-size:13px 11px,11px 13px,9px 17px,17px 11px,11px 19px}.wm-finish-chip[aria-pressed=true] span,.wm-finish-chip:focus-visible span{outline:2px solid #325d58;outline-offset:3px}.wm-finish-options{display:flex;flex-wrap:wrap;align-items:center;gap:.32rem .65rem}.wm-finish-chips .wm-finish-options label{display:inline-flex;align-items:center;gap:.35rem;margin:0;font-size:.84rem}.wm-finish-chips .wm-finish-options select,.wm-finish-chips .wm-finish-clear{width:auto;min-height:36px;font:inherit;color:inherit}.wm-finish-chips .wm-finish-clear{background:#f8f7f1;border:1px solid #aeafa8;border-radius:5px;padding:0 .45rem;cursor:pointer}.wm-finish-chips output{display:block;margin:.16rem 0;font-weight:600;font-size:.82rem}.wm-finish-chips small{display:block;font-size:.78rem}';
      document.head.append(style);
    }
    const box = document.createElement('fieldset');
    box.className = 'wm-finish-chips';
    const legend = document.createElement('legend');
    legend.textContent = 'Colour samples';
    const row = document.createElement('div');
    row.className = 'wm-finish-chip-row';
    let activeCode = '';
    const choices = shades.map(([code, label, hex]) => {
      const target = document.createElement('button');
      target.type = 'button';
      target.className = 'wm-finish-chip';
      target.title = code+' · '+label;
      target.value = code;
      target.setAttribute('aria-label',target.title);
      const sample = document.createElement('span');
      sample.style.setProperty('--wm-chip',hex);
      sample.setAttribute('aria-hidden','true');
      target.append(sample);
      row.append(target);
      target.addEventListener('click', () => {
        activeCode = code;
        refresh();
        onChange();
      });
      return target;
    });
    const controls = document.createElement('div');
    controls.className = 'wm-finish-options';
    const finishLabel = document.createElement('label');
    finishLabel.append(document.createTextNode('Finish'));
    const finish = document.createElement('select');
    for (const [value,label] of [['s','Smooth matt'], ['t','Textured matt']]) {
      const option = document.createElement('option');
      option.value=value; option.textContent=label; finish.append(option);
    }
    finishLabel.append(finish);
    const clear = document.createElement('button');
    clear.type = 'button'; clear.textContent = 'Use standard finish'; clear.className='wm-finish-clear';
    controls.append(finishLabel,clear);
    const current = document.createElement('output');
    current.setAttribute('aria-live','polite');
    const note = document.createElement('small');
    note.textContent = 'The estimate includes the selected powder-coat finish. Confirm the physical colour sample before ordering.';
    box.append(legend,row,controls,current,note);
    if (anchor) anchor.after(box); else form.append(box);
    const get = () => selected(activeCode+'__'+finish.value);
    const refresh = () => {
      const colour = get();
      box.dataset.texture = String(finish.value === 't');
      choices.forEach(button => button.setAttribute('aria-pressed', String(button.value === activeCode)));
      current.textContent = colour?.label || '';
      clear.disabled = !colour;
    };
    const set = id => {
      const colour=selected(id);
      activeCode = colour?.code || '';
      finish.value=colour?.texture?'t':'s';
      refresh();
    };
    box.addEventListener('input',event => event.stopPropagation());
    box.addEventListener('change', () => { refresh(); onChange(); });
    clear.addEventListener('click', () => { set(''); onChange(); });
    set('');
    return { get,set };
  }
  const pricingFinish = shade => shade?.texture ? 'black_texture' : shade?.code === 'SC18AN' ? 'white' : 'black';
  window.woodenMaxFinishPicker = {mount,tint,edge,pricingFinish};
})();
