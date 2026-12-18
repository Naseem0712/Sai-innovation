(() => {
  const form = document.getElementById('minimul-form');
  if (!form) return;
  const route = document.querySelector('link[rel="canonical"]').href;
  const sourcePage = route.replace(/\/$/, '').split('/').pop();
  const panelId = form.closest('section[aria-labelledby]')?.id || 'price-calculator-seo-slim-luxury';
  const field = (name) => form.elements.namedItem(name);
  const out = document.getElementById('minimul-area');
  const status = document.getElementById('minimul-price-status');
  const note = document.getElementById('minimul-estimate-note');
  const save = document.getElementById('minimul-save');
  const preview = document.getElementById('minimul-preview');
  const caption = document.getElementById('minimul-preview-caption');
  const openingModule = preview && typeof preview.after==='function' ?
    import('/js/woodenmax-opening.js?v=20261218-relief2').catch(()=>null):null;
  const showOperation = (svg,generation) => openingModule?.then(()=>{
    if(generation===serial)window.WoodenMaxOpening?.mount(preview,svg);
  });
  const presets = Array.from(document.querySelectorAll('.minimul-size'));
  const w = field('width'), h = field('height'), qty = field('qty'), glass = field('glass'), unit = field('unit');
  const digits = new Intl.NumberFormat('en-IN', {maximumFractionDigits:2});
  let previous = unit.value, queued, current, prior, serial = 0;
  const finishes = window.woodenMaxFinishPicker;
  const finishPicker = finishes?.mount(form, form.querySelector('.minimul-fields'), () => schedule());
  const selectedShade = () => finishPicker?.get();
  const size = () => {
    if (!form.checkValidity()) return null;
    const factor = unit.value === 'ft' ? 304.8 : 1;
    return {
      width: Number((w.valueAsNumber * factor).toFixed(3)),
      height: Number((h.valueAsNumber * factor).toFixed(3)),
      qty: qty.valueAsNumber, glass: glass.value, colour:'black',
      ...(selectedShade() ? {finishShade:selectedShade().id} : {}),
      glassShutters: Number(field('shutters').value), rollingMesh: field('mesh').value !== 'No mesh',
      market:'IN'
    };
  };
  const glassLabel = () => glass.selectedOptions[0].label;
  const meshLabel = (x) => x.rollingMesh ? 'Separate full-opening rolling mesh' : 'No mesh';
  const fixingSpec = (x, data) => {
    if (x.height > 3657.6) return 'Fixing depth needs engineering review.';
    if (x.height < 1524) return 'Slim interlock configuration: confirm fixing depth on site.';
    const a = Number(data?.trackDepthMm), b = Number(data?.interlockDepthMm), c = Number(data?.fixingDepthMm);
    if ([a,b,c].every(n => Number.isFinite(n) && n > 0) && Math.abs(a+b-c) <= .02) {
      return 'Standard reinforced set: '+digits.format(c)+' mm ('+digits.format(a)+' mm track + '+digits.format(b)+' mm interlock). Confirm on site.';
    }
    return 'Standard reinforced set: 175 mm (76 mm track + 99 mm interlock). Confirm on site.';
  };
  const recessedSill = 'Bottom track recessed in finished floor; confirm recess and drainage on site.';
  const fmt = (p) => {
    const n = Number(p?.amount);
    const currency = String(p?.currency || 'INR');
    if (!(n > 0)) return '';
    try { return new Intl.NumberFormat('en-IN',{style:'currency',currency,maximumFractionDigits:2}).format(n); } catch { return ''; }
  };
  const imageUrl = (svg) => 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
  const savedImageUrl = (svg) => {
    if (svg.length > 65000) return '';
    return 'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...new TextEncoder().encode(svg)));
  };
  const sketch = (x) => {
    const k = Math.min(412 / x.width, 179 / x.height);
    const ww = x.width*k, hh = x.height*k, left = 278-ww/2, top = 125-hh/2;
    const right = left+ww, bottom = top+hh, count = x.glassShutters;
    const stile = Math.min(4, ww/(count*6), hh/7);
    const span = ww/count;
    const n = (v) => Number(v.toFixed(2));
    const rect = (l,t,w,h,fill='none', stroke='#34434b', sw='.78') =>
      '<rect x="'+n(l)+'" y="'+n(t)+'" width="'+n(Math.max(.02,w))+'" height="'+n(Math.max(.02,h))+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
    const line = (x1,y1,x2,y2,ink='#435761',sw='.7',extra='') =>
      '<line x1="'+n(x1)+'" y1="'+n(y1)+'" x2="'+n(x2)+'" y2="'+n(y2)+'" stroke="'+ink+'" stroke-width="'+sw+'" '+extra+'/>';
    const label = (x,y,t,fx='',size=10,ink='#33464f') =>
      '<text x="'+n(x)+'" y="'+n(y)+'" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+size+'" fill="'+ink+'" '+fx+'>'+t+'</text>';
    const rail = Math.min(2.4,span/15,hh/5);
    const paint = selectedShade();
    const glassFill = '#edf4f5', panelInk = paint ? finishes.edge(paint.hex) : '#32454e', dimInk = '#5e6e75';
    const panels = Array.from({length:count}, (_,i)=>{
      // Keep the visual meeting detail fine at every preset; these offsets
      // are illustration strokes, not physical interlock cut dimensions.
      const x0 = left+i*span+(i===0?rail:-(i%2?stile*.32:stile*.7));
      const x1 = left+(i+1)*span-(i===count-1?rail:-(i%2?stile*.7:stile*.32));
      const y = top+rail+(i%2)*.38, y1 = bottom-rail-(i%2)*.38;
      const shape = rect(x0,y,x1-x0,y1-y,paint?.hex || '#f8faf8',panelInk,'.72') +
        rect(x0+stile,y+stile,x1-x0-stile*2,y1-y-stile*2,glassFill,'#67818c','.48');
      const handle = Math.min(7, hh/7), cy = (y+y1)/2;
      const hx = i<count/2?x0+stile*.48:x1-stile*.48;
      const cx = (x0+x1)/2, dir = count===2?(i===0?1:-1):(i<count/2?-1:1);
      const arrow = hh>36 && span>47 ? line(cx-dir*8,cy,cx+dir*8,cy,'#718891','.58','marker-end="url(#motion)"') : '';
      const hardware = handle>1.8?line(hx,cy-handle/2,hx,cy+handle/2,'#43535b','.83','stroke-linecap="round"'):'';
      const id = hh > 44 && span > 58 ? label(cx,cy+17,'A'+(count-i),'',8,'#385e79') : '';
      return {shape, symbol:arrow+hardware+id};
    });
    const outer = rect(left,top,ww,hh,paint?.hex || 'none',paint ? panelInk : '#253139','.98').replace('<rect ', '<rect data-window-frame="" ');
    const sill = line(left,bottom-rail*.86,right,bottom-rail*.86,'#405863','.67');
    const mesh = x.rollingMesh ? rect(left+rail,top+rail,ww-rail*2,hh-rail*2,'url(#mesh)','#647a83','.48') : '';
    const dy = bottom+13, dx = left-19;
    const hd = line(left,bottom+2,left,dy+4,dimInk,'.52') + line(right,bottom+2,right,dy+4,dimInk,'.52') +
      line(left,dy,right,dy,dimInk,'.62','marker-start="url(#dim)" marker-end="url(#dim)"') +
      label((left+right)/2,dy+14,x.width+' mm');
    const ht = line(left-2,top,dx-4,top,dimInk,'.52')+line(left-2,bottom,dx-4,bottom,dimInk,'.52')+
      line(dx,top,dx,bottom,dimInk,'.62','marker-start="url(#dim)" marker-end="url(#dim)"')+
      label(dx-6,(top+bottom)/2,x.height+' mm','transform="rotate(-90 '+n(dx-6)+' '+n((top+bottom)/2)+')"');
    const py = 267, pl = 97, pr = 459, pw = pr-pl, pspan=pw/count;
    const runs = Array.from({length:count},(_,i)=>{
      const l=pl+i*pspan, r=pl+(i+1)*pspan, lane=count===2?i:i%2;
      return line(l-(i?1.6:0),py+lane*4,r+(i<count-1?1.6:0),py+lane*4,panelInk,'.86');
    }).join('');
    const plan = label(278,254,'TWO-TRACK PLAN · SCHEMATIC', '', 8) +
      rect(pl,py-3,pw,10,'none','#6c7c81','.51') + runs +
      (x.rollingMesh?line(pl,py+11,pr,py+11,'#71848d','.63','stroke-dasharray="2 3"'):'');
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 300" role="img" aria-label="MINIMUL square-joint sliding window schematic">' +
      '<defs><marker id="dim" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 .4L5 3 0 5.6" fill="none" stroke="#5e6e75" stroke-width=".75"/></marker><marker id="motion" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 1L5 3 0 5" fill="none" stroke="#718891" stroke-width=".8"/></marker><pattern id="mesh" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6V0h6" fill="none" stroke="#597681" opacity=".34" stroke-width=".42"/></pattern></defs>' +
      '<rect width="520" height="300" fill="#fbfbf8"/>'+outer+panels.map(p=>p.shape).join('')+mesh+
      panels.map(p=>p.symbol).join('')+sill+hd+ht+plan+'</svg>';
  };
  const render = (x, svg, installation) => {
    preview.src = imageUrl(window.woodenMaxCompactElevation?.(svg, x.width, x.height) || svg);
    preview.hidden = false;
    caption.textContent = 'Layout illustration only, not a fabrication drawing.' + (x.rollingMesh ? ' Separate rolling screen sized to the full opening.' : '') + ' ' + fixingSpec(x, installation);
  };
  const fingerprint = (x) => JSON.stringify(x);
  const setPrice = (m) => {status.textContent = m;};
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'minimul-button wm-window-preview-retry';
  retry.textContent = 'Retry price';
  retry.hidden = true;
  status.after(retry);
  retry.addEventListener('click', () => schedule());
  const schedule = () => {
    retry.hidden = true;
    h.min = w.min = unit.value === 'ft' ? '0.01' : '1';
    clearTimeout(queued);
    prior?.abort();
    current = null;
    note.textContent = '';
    const generation = ++serial;
    const x = size();
    save.disabled = !x || x.height > 3657.6;
    presets.forEach((button) => {
      const [fw,fh]=button.dataset.size.split(',').map(Number);
      button.setAttribute('aria-pressed', String(!!x && Math.abs(x.width-fw*304.8)<.04 && Math.abs(x.height-fh*304.8)<.04 && (!button.dataset.shutters || x.glassShutters===Number(button.dataset.shutters))));
    });
    if (!x || !(x.height > 0 && x.width > 0)) {
      showOperation(null,generation);
      preview.hidden = true;
      out.textContent = 'Enter width, height and quantity to calculate opening area.';
      setPrice('Enter a valid opening size.');
      return;
    }
    const area = x.width*x.height/(304.8*304.8);
    out.textContent = digits.format(area) + ' sq ft per window · ' + digits.format(area*x.qty) + ' sq ft total';
    current = {key:fingerprint(x), svg:sketch(x), price:'', specs:[]};
    if(!window.WoodenMaxOpening?.pending(preview))render(x, current.svg);
    if (x.height > 3657.6) {
      showOperation(null,generation); render(x,current.svg);
      setPrice('Engineering review required. Above 12 ft is not a standard MINIMUL configuration. Send the size for review; no price or checkout is available.');
      return;
    }
    if (x.glass === 'custom') {
      showOperation(null,generation); render(x,current.svg);
      setPrice('Custom glass needs a quote. Tell us the build-up and thickness (5–13.5 mm, no DGU).');
      return;
    }
    save.disabled = true;
    setPrice('Checking the selected configuration…');
    queued = setTimeout(async () => {
      const controller = new AbortController();
      prior = controller;
      const slow = setTimeout(() => {
        if (generation === serial) setPrice('Drawing ready. The online budget is still loading.');
      },6500);
      try {
        const url = 'https://weos.allukraft.com/api/public/woodenmax/minimul-preview';
        const {finishShade,...configuration} = x;
        const options = {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(configuration),signal:controller.signal};
        const d = window.woodenMaxWindowJson ? await window.woodenMaxWindowJson(url,options) : await fetch(url,options).then(r=>{
          if (!r.ok) throw Error('Preview unavailable');
          return r.json();
        });
        if (generation !== serial) return;
        current.installation = d.installationGeometry;
        if (typeof d.svg === 'string' && d.svg.length < 65000 && /^\s*<svg[\s>]/.test(d.svg)) {
          current.svg = finishes?.tint(d.svg, selectedShade()) || d.svg;
        }
        render(x, current.svg, current.installation);
        showOperation(current.svg,generation);
        current.specs = Array.isArray(d.specifications) ? d.specifications.filter(v=>v && typeof v.label==='string' && typeof v.value==='string' && /^(frame|joint|track|shutter|glass|mesh|finish|hardware|interlock|opening)/i.test(v.label) && !/[₹]|rate|cost|amount|price|subtotal/i.test(v.label+' '+v.value)).slice(0,8) : [];
        if (finishShade) {
          setPrice('Selected colour and finish need a confirmed quote. Save the configuration to My Estimate.');
          return;
        }
        if (d.status === 'budget') {
          current.estimateBeforeGst = Number(d.priceBeforeGst?.amount) || 0;
          current.price = fmt(d.priceBeforeGst);
          const taxed = fmt(d.priceWithGst);
          if (current.price) {
            setPrice('Estimated window price: '+current.price+' before GST'+(taxed?' · '+taxed+' including GST':'')+
              '. For planning; final quotation follows specification and site review.');
            return;
          }
        }
        setPrice('Price by confirmed quote. Send your selected configuration for review.');
      } catch (error) {
        if (generation === serial) {
          retry.hidden = [400,404,422].includes(error.status);
          setPrice('Online budget unavailable. You can still save or send the exact configuration for a quote.');
        }
      } finally {
        clearTimeout(slow);
        if (generation === serial) save.disabled = false;
      }
    }, 280);
  };
  form.addEventListener('input', (e) => { if (e.target !== unit) schedule(); });
  unit.addEventListener('change', () => {
    if (unit.value !== previous) {
      const factor = unit.value === 'ft' ? 1 / 304.8 : 304.8;
      for (const input of [w,h]) if (input.value) input.value = String(Number((input.valueAsNumber * factor).toFixed(3)));
      previous = unit.value;
    }
    schedule();
  });
  presets.forEach(button=>button.addEventListener('click',()=>{
    const [a,b] = button.dataset.size.split(',');
    unit.value = previous = 'ft';
    w.value = a;
    h.value = b;
    if (button.dataset.shutters) field('shutters').value = button.dataset.shutters;
    schedule();
    if (button.hasAttribute('data-villa-card')) {
      const panel = document.getElementById(panelId);
      if (panel) {
        panel.scrollIntoView({block:'start', behavior:'auto'});
        w.focus({preventScroll:true});
      }
    }
  }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const x = size();
    if (!x) return;
    const msg = ['Hi WoodenMax, please quote MINIMUL sliding windows:',
      'Opening: '+x.width+' × '+x.height+' mm',
      'Quantity: '+x.qty,'Layout: 2 tracks / '+x.glassShutters+' glass shutters',
      'Glass: '+glassLabel(), ...(selectedShade() ? ['Finish: '+selectedShade().label] : []), 'Screen: '+meshLabel(x),out.textContent,
      'Fixing: '+fixingSpec(x, current?.installation),recessedSill,
      ...(x.height>3657.6?['Engineering review required: height above 12 ft.']:[]),'Project location: '].join('\n');
    location.assign('https://wa.me/917895328080?text=' + encodeURIComponent(msg));
  });
  save.addEventListener('click',()=>{
    const x = size(), store = window.WoodenMaxQuoteStore;
    if (!x || !store || x.height > 3657.6) return;
    const latest = current?.key===fingerprint(x)?current:null;
    const label = 'MINIMUL 14 mm Luxury Sliding Window';
    const details = [
      {label:'Opening size',value:x.width+' × '+x.height+' mm'},
      {label:'Window layout',value:'2 tracks / '+x.glassShutters+' glass shutters'},
      {label:'Quantity',value:String(x.qty)}, {label:'Glass',value:glassLabel()}, {label:'Mesh',value:meshLabel(x)},
      {label:'Fixing depth',value:fixingSpec(x, latest?.installation)}, {label:'Floor track',value:recessedSill},
      {label:'Profile series',value:'MINIMUL · 14 mm centre sightline'},
      {label:'Joinery',value:'90° male–female frame and shutter joints'},
      {label:'Running rail',value:'SS304 bottom rail'},
      {label:'Seals',value:'EPDM track gasket and shutter brush seals'},
      ...(selectedShade() ? [{label:'Exterior finish',value:selectedShade().label}]
        : (latest?.specs || []).filter(row => /^finish$/i.test(row.label)))
    ];
    const row = {
      productName:label,savedProductName:label,productType:'Aluminium Windows',category:'Aluminium Windows',
      productId:'minimul',calculatorId:'minimul',pageUrl:route+'#'+panelId,
      area:x.width+' × '+x.height+' mm',qty:x.qty,exactAmount:0,amount:latest?.price ? latest.price + ' · Estimate' : 'Custom quotation',range:{min:0,max:0},
      details,weosWindow:{page:sourcePage, selection:x,basis:'pending',
        estimateBeforeGst:latest?.estimateBeforeGst || null,drawing:savedImageUrl(latest?.svg || sketch(x))}
    };
    const active = store.getEditing && store.get(store.getEditing());
    if (active?.productId === 'minimul') {
      store.update(active.itemId,row);
      store.clearEditing();
      save.textContent = 'Add to My Estimate';
    } else store.add(row);
    note.textContent = 'Added to My Estimate. You can add another size or download the project PDF.';
  });
  const restore = () => {
    const store = window.WoodenMaxQuoteStore;
    const active = store && store.get(store.getEditing());
    const x = active?.productId === 'minimul' ? active.weosWindow?.selection : null;
    if (!x) return;
    finishPicker?.set(x.finishShade);
    unit.value = previous = 'mm';
    w.value = x.width; h.value = x.height; qty.value = x.qty;
    glass.value = x.glass;
    field('shutters').value = String(x.glassShutters);
    field('mesh').value = x.rollingMesh ? 'Separate rolling mesh' : 'No mesh';
    save.textContent = 'Update My Estimate';
    schedule();
  };
  document.addEventListener('wm-weos-edit-window', restore);
  document.addEventListener('DOMContentLoaded', restore, {once:true});
  form.querySelector('button[type="submit"]').hidden = false;
  save.hidden = false;
  schedule();
})();
