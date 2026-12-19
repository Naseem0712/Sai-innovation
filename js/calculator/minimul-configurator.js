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
    import('/js/woodenmax-opening.js?v=20261219-compact-motion').catch(()=>null):null;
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
    if (!svg) return '';
    const bytes = new TextEncoder().encode(svg);
    if (bytes.length > 65000) return '';
    let binary = '';
    for (let at = 0; at < bytes.length; at += 8192) binary += String.fromCharCode(...bytes.subarray(at, at + 8192));
    return 'data:image/svg+xml;base64,' + btoa(binary);
  };
  const render = (x, svg, installation) => {
    preview.src = imageUrl(window.woodenMaxCompactElevation?.(svg, x.width, x.height) || svg);
    preview.hidden = false;
    caption.textContent = 'Layout illustration only, not a fabrication drawing.' + (x.rollingMesh ? ' Separate rolling screen sized to the full opening.' : '') + ' ' + fixingSpec(x, installation);
  };
  const fingerprint = (x) => JSON.stringify(x);
  const setPrice = (m) => {status.textContent = m;};
  const savedSelections = new Map();
  function savedCurrent(x, store = window.WoodenMaxQuoteStore) {
    if (!x) return null;
    const key = fingerprint(x);
    const row = store?.get(savedSelections.get(key));
    return row?.productId === 'minimul' && row.weosWindow?.page === sourcePage &&
      fingerprint(row.weosWindow.selection) === key ? row : null;
  }
  function syncSave(x) {
    const store = window.WoodenMaxQuoteStore;
    const earlier = savedCurrent(x,store);
    const active = store?.get(store?.getEditing());
    const canUpgrade = earlier && !earlier.weosWindow.drawing && !!savedImageUrl(current?.svg);
    save.disabled = !x || !store || x.height > 3657.6 || (!!earlier && !canUpgrade && active?.itemId !== earlier.itemId);
    save.textContent = earlier ? (canUpgrade ? 'Update drawing in My Estimate' : 'Saved in My Estimate')
      : active?.productId === 'minimul' ? 'Update My Estimate' : 'Add to My Estimate';
  }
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
    syncSave(x);
    showOperation(null,generation);
    preview.hidden = true;
    preview.removeAttribute('src');
    caption.textContent = '';
    presets.forEach((button) => {
      const [fw,fh]=button.dataset.size.split(',').map(Number);
      button.setAttribute('aria-pressed', String(!!x && Math.abs(x.width-fw*304.8)<.04 && Math.abs(x.height-fh*304.8)<.04 && (!button.dataset.shutters || x.glassShutters===Number(button.dataset.shutters))));
    });
    if (!x || !(x.height > 0 && x.width > 0)) {
      out.textContent = 'Enter width, height and quantity to calculate opening area.';
      setPrice('Enter a valid opening size.');
      return;
    }
    const area = x.width*x.height/(304.8*304.8);
    out.textContent = digits.format(area) + ' sq ft per window · ' + digits.format(area*x.qty) + ' sq ft total';
    current = {key:fingerprint(x), svg:'', price:'', specs:[]};
    if (x.height > 3657.6) {
      setPrice('Engineering review required. Above 12 ft is not a standard MINIMUL configuration. Send the size for review; no price or checkout is available.');
      return;
    }
    if (x.glass === 'custom') {
      setPrice('Custom glass needs a quote. Tell us the build-up and thickness (5–13.5 mm, no DGU).');
      return;
    }
    setPrice('Loading the exact WEOS drawing and budget. You can save this configuration with price pending.');
    queued = setTimeout(async () => {
      const controller = new AbortController();
      prior = controller;
      const slow = setTimeout(() => {
        if (generation === serial && !savedCurrent(x)) setPrice('The detailed drawing is taking longer than usual. You can save this configuration now.');
      },6500);
      try {
        const url = 'https://weos.allukraft.com/api/public/woodenmax/minimul-preview';
        const shade = selectedShade();
        const {finishShade,...configuration} = x;
        if (shade) configuration.colour = finishes.pricingFinish(shade);
        const options = {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(configuration),signal:controller.signal};
        const d = window.woodenMaxWindowJson ? await window.woodenMaxWindowJson(url,options) : await fetch(url,options).then(r=>{
          if (!r.ok) throw Error('Preview unavailable');
          return r.json();
        });
        if (generation !== serial) return;
        // The API echoes dimensions rounded to 0.01 mm; inputs allow 0.001 mm.
        const matchesMm = (returned, selected) => typeof returned === 'number' && Math.abs(returned - selected) <= 0.005001;
        if (!matchesMm(d.widthMm,x.width) || !matchesMm(d.heightMm,x.height) || d.quantity !== x.qty ||
            d.glassShutters !== x.glassShutters || d.market !== x.market ||
            d.glass !== x.glass || d.finish !== configuration.colour || d.rollingMesh !== x.rollingMesh ||
            typeof d.svg !== 'string' || !/^\s*<svg[\s>]/.test(d.svg)) {
          throw Error('Mismatched MINIMUL preview');
        }
        current.installation = d.installationGeometry;
        current.svg = finishes?.tint(d.svg, shade) || d.svg;
        render(x, current.svg, current.installation);
        showOperation(current.svg,generation);
        current.specs = Array.isArray(d.specifications) ? d.specifications.filter(v=>v && typeof v.label==='string' && typeof v.value==='string' && /^(frame|joint|track|shutter|glass|mesh|finish|hardware|interlock|opening)/i.test(v.label) && !/[₹]|rate|cost|amount|price|subtotal/i.test(v.label+' '+v.value)).slice(0,8) : [];
        if (shade) current.specs = current.specs.map(v => /^finish$/i.test(v.label) ? {...v,value:shade.label} : v);
        if (d.status === 'budget') {
          current.estimateBeforeGst = Number(d.priceBeforeGst?.amount) || 0;
          current.price = fmt(d.priceBeforeGst);
          const taxed = fmt(d.priceWithGst);
          if (current.price) {
            setPrice('Estimated window price: '+current.price+' before GST'+(taxed?' · '+taxed+' including GST':'')+
              '. '+(shade ? 'Selected powder coat included. ' : '')+'For planning; final quotation follows specification and site review.' + (savedCurrent(x) ? ' Use Update drawing in My Estimate to update your saved item.' : ''));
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
        if (generation === serial) syncSave(x);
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
    const drawing = savedImageUrl(latest?.svg);
    const earlier = savedCurrent(x,store);
    const active = store.get(store.getEditing());
    if (earlier && (earlier.weosWindow.drawing || !drawing) && active?.itemId !== earlier.itemId) return;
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
        : (latest?.specs || []).filter(row => /^finish$/i.test(row.label))),
      ...(!drawing ? [{label:'Drawing status',value:'Current detailed drawing to be confirmed'}] : [])
    ];
    const row = {
      productName:label,savedProductName:label,productType:'Aluminium Windows',category:'Aluminium Windows',
      productId:'minimul',calculatorId:'minimul',pageUrl:route+'#'+panelId,
      area:x.width+' × '+x.height+' mm',qty:x.qty,pricePending:true,exactAmount:0,amount:latest?.price ? latest.price + ' · Estimate' : 'Price pending',range:{min:0,max:0},
      details,weosWindow:{page:sourcePage, selection:x,basis:'pending',
        estimateBeforeGst:latest?.estimateBeforeGst || null,drawing}
    };
    const edit = earlier || (active?.productId === 'minimul' ? active : null);
    let saved;
    try {
      saved = edit ? store.update(edit.itemId,row) : store.add(row);
      if (saved && active?.itemId === edit?.itemId && edit) store.clearEditing();
    } catch { /* keep current configuration available to retry */ }
    if (!saved?.itemId) {
      note.textContent = 'Could not save this configuration. Try again or send your size for a quote.';
      return;
    }
    savedSelections.set(fingerprint(x),saved.itemId);
    syncSave(x);
    note.textContent = drawing
      ? (edit ? 'Detailed configuration updated in My Estimate.' : 'Added to My Estimate with the detailed drawing.')
      : 'Configuration saved in My Estimate. Drawing and price are pending.';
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
