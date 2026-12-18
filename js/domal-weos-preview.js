(() => {
  'use strict';
  const root = document.getElementById('domal-weos-preview') || document.querySelector('[data-estimate-only]');
  if (!root) return;
  const { quote, productName } = root.dataset;
  const starting = {page:root.dataset.page,series:root.dataset.series,
    tracks:Number(root.dataset.tracks || 4),casement:root.dataset.family === 'casement'};
  let {page,series,tracks,casement} = starting;
  let fourTrackBudget = tracks === 4 && page === '4-track-sliding-window-price';
  let key = page || '4-track-sliding-window-price';
  let name = productName || document.querySelector('h1').textContent.trim();
  let catalogue, configuration, marketCountry;
  const quoteLink = root.querySelector('[data-window-quote]');
  const add = root.querySelector('[data-add-estimate]');
  const amount = root.querySelector('[data-package-amount]');
  const foreignAmount = root.querySelector('[data-market-amount]');
  let sizes = [...root.querySelectorAll('[data-size]'), ...(document.querySelectorAll?.('[data-wm-size-deck] [data-size]') || [])];
  const form = root.querySelector('form');
  const status = root.querySelector('.domal-live-status');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'wm-track-primary wm-window-preview-retry';
  retry.textContent = 'Retry preview';
  retry.hidden = true;
  status?.insertAdjacentElement?.('afterend',retry);
  retry.addEventListener('click', () => schedule());
  const getWindowJson = window.woodenMaxWindowJson || (async (url, options) => {
    const r = await fetch(url, options);
    if (!r.ok) throw Error('Preview unavailable');
    return r.json();
  });
  let specPanel, specTable;
  if (status && typeof status.insertAdjacentElement === 'function') {
    specPanel = document.createElement('details');
    specPanel.className = 'wm-track-selected-specs';
    specPanel.open = true;
    specPanel.hidden = true;
    const heading = document.createElement('summary');
    heading.textContent = 'Selected window specifications';
    specTable = document.createElement('dl');
    specPanel.append(heading, specTable);
    (root.querySelector('.wm-track-actions') || status).insertAdjacentElement('afterend', specPanel);
  }
  function showSpecs(rows) {
    if (!specTable) return;
    specTable.replaceChildren();
    rows.forEach(row => {
      if (!row?.label || !row?.value) return;
      const key = document.createElement('dt');
      key.textContent = row.label;
      const value = document.createElement('dd');
      value.textContent = row.value;
      specTable.append(key, value);
    });
    specPanel.hidden = specTable.childElementCount === 0;
  }
  const drawing = root.querySelector('img');
  const openingModule = drawing && typeof drawing.after === 'function'
    ? import('/js/woodenmax-opening.js?v=20261218-angle4').catch(()=>null) : null;
  const showOperation = (svg,generation) => openingModule?.then(() => {
    if (generation===serial) window.WoodenMaxOpening?.mount(drawing,svg);
  });
  const field = name => form.elements.namedItem(name);
  const finishes = window.woodenMaxFinishPicker;
  const finishPicker = finishes?.mount(form, field('finish')?.closest?.('label'), () => {
    requested = true;
    schedule();
  });
  const selectedShade = () => finishPicker?.get();
  const chosen = name => {
    if (name === 'finish' && selectedShade()) return selectedShade().label;
    const label = field(name)?.selectedOptions[0]?.textContent || '';
    return catalogue ? label : label.split(' · ')[0];
  };
  const format = n => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n);
  const store = () => window.WoodenMaxQuoteStore;
  const layoutLabel = () => casement
    ? (field('opening')?.selectedOptions[0]?.textContent || '') + (
        field('extras') && field('extras').value !== 'none' ? ' · ' + chosen('extras') : '')
    : configuration?.label || (fourTrackBudget ? '4 tracks · 4 sliding glass shutters · no mesh track' : tracks === 4
      ? '4-track layout to confirm' : `${tracks} tracks · 2 glass${tracks === 3 ? ' + 1 sliding mesh shutter' : ' · no mesh'}`);
  const openingLabel = () => field('opening')?.selectedOptions[0]?.textContent || '';
  const CASEMENT_GLASS = new Set(['6mm_toughened','8mm_toughened']);
  const GLASS = new Set(['5mm_clear_toughened','6mm_toughened','8mm_toughened','10mm_toughened','lam_5_152_5','dgu_5_8_5']);
  const FOUR_TRACK_GLASS = new Set(['5mm_clear_toughened','6mm_toughened','8mm_toughened']);
  const fourTrackReview = id => fourTrackBudget && ['10mm_toughened','12mm_toughened'].includes(id) && !FOUR_TRACK_GLASS.has(id);
  const FINISH = new Set(['black','white','oak']);
  let timer, active, serial = 0, marketSerial = 0, blobUrl, requested = false, latest = null, waiting = false;

  function optionRecords(select, records, preferred) {
    if (!select) return;
    const v = preferred ?? select.value;
    select.replaceChildren(...records.map(row => new Option(row.label, String(row.id))));
    if (records.some(row => String(row.id) === String(v))) select.value = String(v);
  }
  const configKey = (row, i) => String(row.id ?? [row.tracks, row.glass_count, row.mesh_count].join(':') ?? i);
  const configureCatalogue = (preferred = {}) => {
    if (!catalogue) return;
    const list = catalogue.series || [];
    const picker = field('wm_series');
    const cfg = field('wm_layout');
    if (!picker || !cfg || !list.length) return;
    optionRecords(picker, list, preferred.series || picker.value || starting.series);
    const model = list.find(item => item.id === picker.value);
    if (!model) return;
    picker.closest('label').hidden = list.length === 1;
    const priorSeries = series;
    series = model.id;
    name = key === 'aluminium-window-price-calculator' ? model.label + ' Aluminium Window' : productName || model.label;
    casement = model.family === 'casement';
    const configs = model.configurations || [];
    optionRecords(cfg, configs.map((c, i) => ({id:configKey(c, i),label:c.label + (!c.mesh_count ? ' · no mesh' : '')})),
      preferred.config || (preferred.tracks && preferred.glass_count ? [preferred.tracks, preferred.glass_count, preferred.mesh_count].join(':') : cfg.value));
    const current = configs.find((c,i) => configKey(c,i) === cfg.value) || null;
    configuration = current;
    tracks = Number(current?.tracks ?? (casement ? 0 : starting.tracks));
    fourTrackBudget = tracks === 4 && series === '4track_budget';
    const familyOpening = field('opening');
    const stack = field('stack_side');
    cfg.disabled = !configs.length || casement;
    cfg.closest('label').hidden = !!cfg.disabled;
    if (familyOpening) {
      familyOpening.disabled = !casement;
      familyOpening.closest('label').hidden = !casement;
      if (casement) optionRecords(familyOpening, model.openings || [], preferred.opening);
    }
    if (stack) {
      stack.disabled = !fourTrackBudget;
      stack.closest('label').hidden = !fourTrackBudget;
      if (preferred.stackSide) stack.value = preferred.stackSide;
    }
    const openingChoice = casement ? (model.openings || []).find(o => o.id === familyOpening?.value) : null;
    const extras = field('extras');
    if (extras) { extras.value = 'none'; extras.disabled = true; extras.closest('label').hidden = true; }
    const limitGlass = openingChoice?.glasses || current?.glasses || model.glasses || [];
    const largeSeries = series === '35mm_gulf' || series === '40mm_prestige';
    const glassOptions = fourTrackBudget ? [...limitGlass,
      ...[10,12].filter(mm=>!limitGlass.some(g=>g.id===mm+'mm_toughened')).map(mm=>({id:mm+'mm_toughened',label:mm+' mm clear toughened'}))
    ] : limitGlass;
    for (const row of limitGlass) if (fourTrackBudget) FOUR_TRACK_GLASS.add(row.id);
    optionRecords(field('glass'), glassOptions, preferred.glass ??
      ((priorSeries !== series || !root.dataset.presetSeries) && largeSeries && limitGlass.some(g => g.id === '8mm_toughened') ? '8mm_toughened' : undefined));
    configurePresetSizes(largeSeries, model.label);
    const shownFinish = (openingChoice?.finishes || current?.finishes || model.finishes || []).map(f => ({
      ...f, label:f.wood_grain ? f.label + ' (+5%)' : f.label
    }));
    optionRecords(field('finish'), shownFinish, preferred.finish);
    const label = root.querySelector('[data-series-summary]');
    if (label) label.textContent = model.label;
  };
  function wireSize(button) {
    button.addEventListener('click', () => {
      const [w,h] = button.dataset.size.split(',');
      field('width').value = w; field('height').value = h;
      field('width').dispatchEvent(new Event('input', { bubbles:true }));
      if (button.closest?.('.wm-window-preset-deck')) window.woodenMaxFocusCalculator?.();
    });
  }
  function configurePresetSizes(largeSeries, seriesLabel) {
    const bedroom = !casement && (series === '29mm_premium' || series === '25mm_prestige');
    const balcony = !casement && (largeSeries || fourTrackBudget);
    const room = bedroom ? 'Bedroom Slim Sliding Window' : balcony ? 'Balcony Sliding Window' : '';
    const layout = casement ? openingLabel() : configuration
      ? `${tracks}-track · ${configuration.mesh_count ? 'with mesh' : 'without mesh'}` : '';
    const signature = [series, room, layout].join('|');
    if (root.dataset.presetSignature === signature || fourTrackBudget) return;
    root.dataset.presetSignature = signature;
    root.dataset.presetSeries = series;
    let fieldset = sizes[0]?.closest?.('fieldset');
    if (!fieldset) {
      fieldset = document.createElement('fieldset');
      fieldset.append(document.createElement('legend'));
      form.prepend(fieldset);
    }
    const legend = fieldset.querySelector('legend');
    if (legend) legend.textContent = room ? room + ' sizes (width × height)' : 'Popular sizes (width × height)';
    sizes.forEach(b => b.remove());
    const pairs = balcony
      ? [[6,8],[8,8],[10,10],[6,6],[6,5],[5,5],[5,4],[4,4]]
      : [[4,4],[5,4],[5,5],[6,5],[6,6]];
    const title = room || (casement ? 'Aluminium Casement Window' : 'Aluminium Sliding Window');
    sizes = pairs.map(([w,h]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.size = [w,h].map(v => Math.round(v*304.8*100)/100).join(',');
      const dim = document.createElement('strong');
      dim.className = 'wm-size-dim';
      dim.textContent = `${w} × ${h} ft`;
      const label = document.createElement('span');
      label.className = 'wm-size-name';
      label.textContent = [title, layout].filter(Boolean).join(' · ');
      b.append(dim,label);
      if (seriesLabel) b.title = seriesLabel;
      b.setAttribute('aria-pressed', String(b.dataset.size === [+field('width').value,+field('height').value].join(',')));
      wireSize(b);
      fieldset.append(b);
      return b;
    });
  }
  function connectWindowCards() {
    const sections = document.querySelectorAll?.('.wm-std-pkg[data-product-id="29mm-sliding"], .wm-std-pkg[data-product-id="top-hung-casement"]') || [];
    for (const section of sections) {
      const sectionSeries = section.dataset.productId === 'top-hung-casement' ? '40mm_casement_standard' : '29mm_premium';
      const model = catalogue.series.find(s => s.id === sectionSeries);
      if (!model) continue;
      const opening = model.openings?.find(o=>o.id==='top_hung');
      const layout = model.configurations?.find(c=>c.tracks===2 && c.glass_count===2 && c.mesh_count===0);
      if (!opening && !layout) continue;
      const supported = (opening || layout).glasses || model.glasses || [];
      const mm = n => Math.round(Number(n)*304.8*100)/100;
      function refresh() {
        section.classList.add('wm-live-window-packages');
        const pitch = section.querySelector('.wm-std-pkg-sub');
        const copy = 'Select a size to open the live calculator. Price updates with your options.';
        if (pitch && pitch.textContent !== copy) pitch.textContent = copy;
        section.querySelectorAll('.wm-std-pkg-card').forEach(card=>{
          const width = mm(card.dataset.w), height = mm(card.dataset.h);
          const glassMm = Number(card.dataset.glass || (opening ? 6 : 8));
          const glass = glassMm+'mm_toughened';
          const valid = card.dataset.mesh === '0' && width > 0 && height > 0 &&
            supported.some(g=>g.id===glass);
          card.hidden = !valid;
          if (!valid || card.querySelector('.wm-live-configure-card')) return;
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'wm-live-configure-card';
          button.textContent = 'Configure & price';
          button.setAttribute('aria-label', 'Configure '+card.dataset.w+' by '+card.dataset.h+' ft '+(opening?'top-hung casement':'S29 sliding window'));
          card.append(button);
          button.addEventListener('click', () => {
            configureCatalogue({series:sectionSeries, opening:opening?.id, ...(layout ? {config:configKey(layout,0)} : {}), glass, finish:'black'});
            field('width').value=width;
            field('height').value=height;
            field('qty').value=1;
            field('width').dispatchEvent(new Event('input',{bubbles:true}));
            window.woodenMaxFocusCalculator?.();
          });
        });
      }
      refresh();
      if ('MutationObserver' in window) new MutationObserver(refresh).observe(section,{childList:true,subtree:true});
    }
  }
  async function loadCatalogue() {
    const reserved = root.dataset.cataloguePage;
    if (!reserved) return false;
    try {
      const url = new URL('https://weos.allukraft.com/api/public/woodenmax/window-options');
      url.searchParams.set('page', reserved);
      const json = await getWindowJson(url, {headers:{Accept:'application/json'}});
      if (!Array.isArray(json.series) || !json.series.length) return false;
      catalogue = json;
      page = reserved;
      key = reserved;
      if (!field('wm_series')) {
        const before = field('glass').closest('label');
        const addSelect = (id, label) => {
          if (field(id)) return field(id);
          const group = document.createElement('label');
          group.textContent = label;
          const select = document.createElement('select');
          select.name = id;
          group.appendChild(select);
          before.before(group);
          return select;
        };
        addSelect('wm_series', 'Window series');
        addSelect('wm_layout', 'Tracks / shutters / mesh');
        addSelect('opening', 'Opening');
        const ss = addSelect('stack_side', 'Stacking side (inside view)');
        if (!ss.options.length) optionRecords(ss,[{id:'right',label:'Right stack'},{id:'left',label:'Left stack'}]);
      }
      configureCatalogue();
      return true;
    } catch {
      return false;
    }
  }
  const input = () => ({
    width: +field('width').value, height: +field('height').value, qty: +field('qty').value,
    glass: field('glass').value, finish: field('finish').value,
    ...(selectedShade() ? {finishShade:selectedShade().id} : {}), market: marketCountry || field('market').value,
    ...(casement ? { opening: field('opening').value, extras: field('extras')?.value || 'none' } : {}),
    ...(catalogue ? {series, ...(!casement && configuration ? {
      tracks: configuration.tracks, glass_count: configuration.glass_count, mesh_count: configuration.mesh_count
    } : {})} : {}),
    ...(fourTrackBudget ? {stackSide: field('stack_side')?.value === 'left' ? 'left' : 'right'} : {})
  });
  const estimateReady = () => !catalogue || !!latest?.amountInr || !!latest?.savedDrawing;
  function syncButtonAndQuoteLink() {
    const valid = form.checkValidity();
    add.disabled = !valid || waiting || !store() || !estimateReady();
    const edit = store()?.get(store()?.getEditing());
    const quoted = latest?.amountInr != null;
    add.textContent = edit?.weosWindow?.page === key ? 'Update in My Estimate'
      : page && !quoted && !waiting ? 'Save for a custom quote' : 'Add to My Estimate';
    const url = new URL(quote);
    if (valid) {
      const x = input();
      url.searchParams.set('text', url.searchParams.get('text') + '\n' +
        `${x.width} × ${x.height} mm · Qty ${x.qty} · ${layoutLabel()} · ${chosen('glass')} · ${chosen('finish')} · ${chosen('market')}${fourTrackBudget ? ' · Stack ' + x.stackSide + ' (inside view)' : ''}`);
    }
    quoteLink.href = url.toString();
  }
  async function showMarket(n) {
    const seq = ++marketSerial;
    foreignAmount.hidden = true;
    const cc = marketCountry || field('market').value;
    if (!(n > 0) || cc === 'IN') return;
    if (catalogue) {
      const shown = await window.woodenMaxWindowMarketQuote?.(n,cc).catch(() => null);
      if (seq !== marketSerial) return;
      if (latest && latest.amountInr === n) latest.localQuote = shown || null;
      if (shown) amount.textContent = shown.formatted + ' · supply only';
      foreignAmount.textContent = shown ? 'Market-adjusted budget. Delivery, duties and taxes excluded.'
        : 'Supply only. Displayed in INR because local conversion is unavailable.';
    } else {
      const display = await window.woodenMaxWindowMarketAmount?.(n, cc).catch(() => null);
      if (seq !== marketSerial) return;
      foreignAmount.textContent = display ? display + ' indicative local-market amount. Final export terms on quote.'
        : 'Local conversion unavailable. INR package total shown.';
    }
    foreignAmount.hidden = false;
  }
  function setPrice(n) {
    amount.textContent = n == null ? (catalogue ? '—' : 'Price confirmation required') : `${format(n)} before GST`;
    if (catalogue && n > 0 && (marketCountry || field('market').value) === 'IN') {
      const paise = Math.round(n*100);
      const gst = Math.round(paise*.18);
      foreignAmount.textContent = 'GST @ 18%: ' + format(gst/100) + ' · Total incl. GST: ' + format((paise+gst)/100) + ' · delivery separate';
      foreignAmount.hidden = false;
    } else void showMarket(n);
  }
  function updatePresetCard(selection, amountInr, svgUrl) {
    if (!catalogue) return;
    sizes.forEach(button => {
      if (typeof button.querySelector !== 'function') return;
      const old = button.querySelector('.wm-size-result');
      if (old) old.remove();
      if (!selection || amountInr == null || !svgUrl) return;
      const [w,h] = button.dataset.size.split(',').map(Number);
      if (w !== selection.width || h !== selection.height) return;
      const chip = document.createElement('span');
      chip.className = 'wm-size-result';
      const thumb = document.createElement('img');
      thumb.src = svgUrl;
      thumb.alt = '';
      thumb.width = 48;
      thumb.height = 40;
      const price = document.createElement('span');
      price.textContent = latest?.serviceScope === 'supply_only' ? (latest.localQuote?.formatted || format(amountInr)) + ' · supply only' : format(amountInr) + ' before GST';
      chip.append(thumb, price);
      button.appendChild(chip);
    });
  }
  function fourTrackSpecs(selection) {
    return [
      {label:'Stacking side', value:selection.stackSide === 'left' ? 'Left, viewed from inside' : 'Right, viewed from inside'},
      {label:'Nominal clear opening', value:'Approx. 75% of width when open; exact clear width confirmed on the approved drawing'},
      {label:'Shutter interlock', value:'Three overlapping joints when closed; all four glass shutters move on separate tracks'}
    ];
  }
  let initialLayout;
  function quickLayoutSource() {
    const width = +field('width').value, height = +field('height').value;
    const opening = casement ? field('opening')?.value || (starting.page === 'top-hung-casement-window' ? 'top_hung' : 'side_hung_left') : '';
    return opening === 'custom' ? '' : window.woodenMaxQuickWindowLayout?.({
      width,height,opening,glassCount:configuration?.glass_count ?? (tracks === 4 ? 4 : 2),
      meshCount:configuration?.mesh_count ?? (tracks === 3 ? 1 : 0),stackSide:field('stack_side')?.value, shade:selectedShade()
    });
  }
  function paintQuickLayout() {
    if (!drawing) return false;
    const width = +field('width').value, height = +field('height').value;
    const src = quickLayoutSource();
    if (!src) {
      drawing.hidden=true;
      drawing.removeAttribute('src');
      return false;
    }
    const alt = 'Layout preview for a '+width+' × '+height+' mm opening';
    if (drawing.src !== src) drawing.src = src;
    drawing.alt = alt;
    drawing.setAttribute('data-wm-preview-stage','layout');
    drawing.hidden = false;
    if (root.hidden && root.dataset.keepLegacy && !initialLayout) {
      initialLayout = document.createElement('figure');
      initialLayout.className = 'wm-fast-window-example';
      const image = document.createElement('img');
      image.src = src;
      image.alt = alt;
      image.setAttribute('data-wm-preview-stage','layout');
      const label = document.createElement('figcaption');
      label.textContent = 'Example layout · '+width+' × '+height+' mm';
      initialLayout.append(image,label);
      root.before(initialLayout);
    }
    return true;
  }

  function schedule() {
    active?.abort();
    clearTimeout(timer);
    const current = ++serial;
    retry.hidden = true;
    latest = null;
    showSpecs([]);
    updatePresetCard();
    waiting = false;
    setPrice(null);
    const valid = page && form.checkValidity() && !(casement && field('opening').value === 'custom');
    const detailed = valid && drawing?.dataset?.wmPreviewStage === 'cad';
    if (detailed) window.WoodenMaxOpening?.pending(drawing);
    else showOperation(null,current);
    const layoutReady = detailed || paintQuickLayout();
    if (!valid) {
      syncButtonAndQuoteLink();
      status.textContent = !form.checkValidity() ? 'Enter valid opening dimensions and quantity.' : casement ? 'Save your custom layout to My Estimate for a matching quotation.' : 'Add the actual four-track opening to My Estimate. Price and panel layout need a custom quote.';
      return;
    }
    waiting = true;
    syncButtonAndQuoteLink();
    status.textContent = detailed ? 'Last detailed drawing shown while the updated layout loads…' : layoutReady ? 'Layout ready. Checking the detailed drawing and price…' : 'Updating window drawing and price…';
    timer = setTimeout(async () => {
      const controller = new AbortController();
      active = controller;
      const slow = setTimeout(() => {
        if (current === serial) status.textContent = layoutReady ? 'Layout ready. Detailed drawing and price are still loading.' : 'Still loading your drawing and price. Keep this size selected.';
      }, 6500);
      const selection = input();
      const reviewGlass = fourTrackReview(selection.glass) && !FOUR_TRACK_GLASS.has(selection.glass);
      const directGlass = fourTrackBudget ? FOUR_TRACK_GLASS.has(selection.glass) : catalogue ? !!selection.glass : (casement ? CASEMENT_GLASS : GLASS).has(selection.glass);
      const directFinish = catalogue ? !!selection.finish : FINISH.has(selection.finish);
      const visualOnly = !directGlass || !directFinish || (casement && selection.extras !== 'none');
      const { market, extras, stackSide, finishShade, ...dataInput } = selection;
      const request = { ...dataInput, page, glass: directGlass ? selection.glass : reviewGlass ? '8mm_toughened' : '6mm_toughened',
        finish: directFinish ? selection.finish : 'black', ...(fourTrackBudget ? {stack_side: stackSide} : {}), ...(catalogue ? {market} : {}) };
      try {
        const data = await getWindowJson('https://weos.allukraft.com/api/public/woodenmax/window-preview', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify(request), signal: controller.signal
        });
        clearTimeout(slow);
        if (current !== serial) return;
        const sameLayout = fourTrackBudget
          ? (data.system === 'sliding' && data.trackCount === 4 && data.estimateMethod === 'three_track_cost_reference' &&
            data.glassShutters === 4 && data.meshShutters === 0 && data.stackSide === stackSide &&
            data.drawingBasis === 'layout_only')
          : casement
          ? (data.system === 'casement' && data.opening === selection.opening && data.glassShutters === 1 && data.meshShutters === 0)
          : (data.trackCount === tracks &&
            data.glassShutters === (selection.glass_count ?? 2) &&
            data.meshShutters === (selection.mesh_count ?? tracks - 2));
        if (data.product !== series || data.widthMm !== request.width || data.heightMm !== request.height ||
          data.quantity !== request.qty || !sameLayout ||
          (catalogue && (data.market !== market || data.serviceScope !== (market === 'IN' ? 'supply_installation' : 'supply_only'))) ||
          typeof data.previewSvg !== 'string' || !data.previewSvg.includes('<svg')) throw Error('Mismatched preview');
        const svg = finishes?.tint(data.previewSvg, selectedShade()) || data.previewSvg;
        const elevation = window.woodenMaxCompactElevation?.(svg, request.width, request.height) || svg;
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        blobUrl = URL.createObjectURL(new Blob([elevation], { type: 'image/svg+xml' }));
        if (drawing) {
          drawing.src = blobUrl;
          drawing.setAttribute('data-wm-preview-stage','cad');
          drawing.alt = `${casement ? openingLabel() : tracks + "-track"} layout drawing for ${request.width} × ${request.height} mm`;
          drawing.hidden = false;
        }
        showOperation(svg,current);
        const savedDrawing = toSafeImage(svg);
        const isPriceForSelection = !finishShade && !visualOnly && !!savedDrawing &&
          data.glass === selection.glass && data.finish === selection.finish &&
          ['verified','indicative'].includes(data.priceBasis);
        const n = isPriceForSelection ? data.priceBeforeGst?.lineTotal : null;
        latest = { amountInr: typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null,
          basis: isPriceForSelection ? data.priceBasis : 'pending', svg, savedDrawing, serviceScope:data.serviceScope,
          specs: fourTrackBudget ? fourTrackSpecs(selection) : Array.isArray(data.windowSpecs) ? data.windowSpecs.filter(row => isPriceForSelection ||
            (row && /^(profile series|track section|top \/ bottom track|side tracks|outer frame)$/i.test(row.label))) : [],
          notes: isPriceForSelection && Array.isArray(data.priceNotes) ? data.priceNotes : [] };
        if (catalogue && market !== 'IN' && latest.amountInr != null) {
          amount.textContent = format(latest.amountInr) + ' · supply only';
          await showMarket(latest.amountInr);
          if (current !== serial) return;
        } else setPrice(latest.amountInr);
        showSpecs(finishShade ? [{label:'Exterior finish',value:chosen('finish')}, ...latest.specs] : latest.specs);
        updatePresetCard(selection,latest.amountInr,blobUrl);
        if (latest.amountInr != null && requested) {
          window.trackMatchedCalculatorView?.(series, name);
          window.trackMatchedCalculatorCalculation?.({product_id:series, product_name:name,
            total_cost:latest.amountInr, total_area:Math.round(selection.width * selection.height * selection.qty / 92903.04 * 100)/100,
            layout:casement ? selection.opening : `${data.trackCount}:${data.glassShutters}:${data.meshShutters}`,
            config_key:JSON.stringify([page, series, selection.width, selection.height, selection.qty, selection.glass,
              selection.finish, selection.opening, selection.stackSide, data.trackCount, data.glassShutters, data.meshShutters])});
        }
        status.textContent = finishShade
          ? 'Selected colour and finish need a confirmed quote. Save the configuration to My Estimate.'
          : reviewGlass
          ? 'Layout preview only. Save this configuration to My Estimate to confirm glass fit and price.'
          : catalogue
          ? (latest.amountInr ? 'Package price before GST. Change an option to update the drawing and amount.'
            : 'Price needs confirmation. Save this drawing and configuration to My Estimate.')
          : fourTrackBudget
          ? (latest.amountInr ? '4-track budget amount. Exact clear opening, glass fit and price are confirmed on the project quote.'
            : 'CAD layout shown. Selected glass or finish needs a custom 4-track quote.')
          : latest.amountInr
          ? [latest.basis === 'indicative' ? 'Budget estimate.' : 'Window package amount.', ...latest.notes].join(' ')
          : 'Base layout preview. The selected glass, finish or add-on still needs price confirmation.';
      } catch (error) {
        if (current === serial) {
          const rejected = [400,404,422].includes(error.status);
          retry.hidden = rejected;
          // Compute the current selection independently; the visible drawing might still be the previous size.
          const quick = quickLayoutSource();
          const prefix = 'data:image/svg+xml;charset=UTF-8,';
          if (quick?.startsWith(prefix)) {
            const svg = decodeURIComponent(quick.slice(prefix.length));
            showOperation(null,current);
            paintQuickLayout();
            latest = {savedDrawing:toSafeImage(svg), layoutOnly:true,
              specs:fourTrackBudget ? fourTrackSpecs(selection) : [],
              serviceScope:catalogue && market !== 'IN' ? 'supply_only' : undefined};
          }
          status.textContent = latest?.savedDrawing ? 'Save this layout to My Estimate. The detailed drawing and price need confirmation.' : reviewGlass ? 'Send your size to check the fit and quote this glass.' : rejected
            ? 'This selection needs a quote. Send the opening size and options.'
            : detailed ? 'Last detailed drawing shown. Retry to update the size and price.' : layoutReady ? 'Layout preview shown. Live price is unavailable right now. Retry without changing your size.' : 'The preview service hasn’t responded. Retry without changing your size.';
        }
      } finally {
        clearTimeout(slow);
        if (current === serial) { waiting = false; syncButtonAndQuoteLink(); }
      }
    }, 250);
  }
  function editFromStore() {
    const item = store()?.get(store()?.getEditing());
    const previousMain = !!catalogue && key === 'aluminium-window-price-calculator' && item?.pageUrl?.includes('/aluminium-window-price-calculator#');
    if (item?.weosWindow?.page !== key && !previousMain) return false;
    const x = item.weosWindow.selection || {};
    finishPicker?.set(x.finishShade);
    if (catalogue) configureCatalogue({...x, series:x.series || item.productId});
    if (fourTrackBudget && field('stack_side')) field('stack_side').value = x.stackSide === 'left' ? 'left' : 'right';
    ['width','height','qty','glass','finish','market','opening','extras'].forEach(k => { if (x[k] != null && field(k)) field(k).value = x[k]; });
    return true;
  }
  function toSafeImage(svg) {
    if (!svg || svg.length > 65000) return '';
    const bytes = new TextEncoder().encode(svg);
    return 'data:image/svg+xml;base64,' + btoa(String.fromCharCode(...bytes));
  }
  function migrateDrafts() {
    const s = store();
    if (!s) return;
    try {
      const storageKey = 'wm_window_project_draft_v1';
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const items = JSON.parse(raw);
      if (!Array.isArray(items)) return;
      items.slice(0,20).forEach((it, i) => {
        if (!it || typeof it.description !== 'string') return;
        const source = `wm-draft-${i}:${it.description}`;
        if (s.list().some(row => row.weosDraftSource === source)) return;
        s.add({ productType:'Aluminium Windows', category:'Aluminium Windows',
          productName:it.description.split(' · ')[0], amount:'Price pending', exactAmount:0,
          details:[{ label:'Saved configuration',value:it.description },{label:'Price status',value:'Confirmation required'}],
          weosWindow:{basis:'pending'}, weosDraftSource:source });
      });
      // Only retire the old cache after every saved row is present in My Estimate.
      if (s.list().filter(row => row.weosDraftSource).length >= items.filter(it=>it && typeof it.description==='string').length) localStorage.removeItem(storageKey);
    } catch {}
  }
  const presetAxes = ['width','height'].map(axis=>[axis,form.querySelector?.('[data-four-track-'+axis+']')]);
  const syncPresetAxes = () => presetAxes.forEach(([axis,picker])=>{
    if (!picker) return;
    const ft = String(Math.round(Number(field(axis).value)/304.8*1000)/1000);
    picker.value = Number(field(axis).value) === Math.round(Number(ft)*304.8*100)/100 && Array.from(picker.options).some(o=>o.value===ft) ? ft : '';
  });
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', e => {
    const preset = presetAxes.find(([,picker])=>picker === e.target);
    if (preset && e.target.value) field(preset[0]).value = String(Math.round(Number(e.target.value)*304.8*100)/100);
    if (!preset || e.target.value) syncPresetAxes();
    if (e.target === field('finish')) finishPicker?.set('');
    if (e.target === field('market')) { syncButtonAndQuoteLink(); void showMarket(latest?.amountInr); return; }
    if (catalogue && (e.target === field('wm_series') || e.target === field('wm_layout') || e.target === field('opening'))) configureCatalogue();
    requested = true;
    sizes.forEach(b => {
      const [w,h] = b.dataset.size.split(',').map(Number);
      b.setAttribute('aria-pressed', String(w === +field('width').value && h === +field('height').value));
    });
    schedule();
  });
  sizes.forEach(wireSize);
  add.addEventListener('click', () => {
    const s = store();
    if (!s || waiting || !form.checkValidity() || !estimateReady()) return;
    const sel = input(), price = latest?.amountInr ?? null;
    const activeEdit = s.get(s.getEditing());
    const edit = activeEdit?.weosWindow?.page === key;
    const productUrl = new URL('/products/aluminium-windows/' + key, location.origin).href + '#' +
      (root.closest('[id^="price-calculator-"]')?.id || root.id || 'price-calculator-seo-4track');
    const actualProductUrl = document.querySelector('link[rel="canonical"]')?.href;
    const ownAnchor = root.closest('[id^="price-calculator-"]')?.id;
    const pageUrl = actualProductUrl && ownAnchor ? actualProductUrl + '#' + ownAnchor : productUrl;
    const details = [
      {label:'Opening size',value:`${sel.width} × ${sel.height} mm`},
      {label:'Window layout',value:layoutLabel()},
      {label:'Quantity',value:String(sel.qty)},
      {label:'Area per unit',value:(sel.width * sel.height / 92903.04).toFixed(2) + ' sq ft'},
      {label:'Extrusion',value:'6063-T6 aluminium'},
      {label:'Glass',value:chosen('glass')},
      {label:'Exterior finish',value:chosen('finish')},
      ...(casement && sel.extras !== 'none' ? [{label:'Selected add-on',value:chosen('extras')}] : []),
      ...(latest?.specs || []),
      ...(!latest?.specs?.some(row => /assembly weight|window weight|unit weight/i.test(row.label)) ? [{label:'Assembly weight',value:'To be confirmed for the selected size and specification'}] : []),
      ...(latest?.serviceScope === 'supply_only' ? [{label:'Scope',value:'Export supply only · installation not included'}] : []),
      ...(fourTrackBudget && price != null ? [{label:'Estimate basis',value:'4-track budget amount. Drawing is for layout only. Confirm clear opening, glass fit and price before manufacture.'}] : []),
      {label:'Price status',value:price == null ? 'Confirmation required' : latest.basis === 'indicative' ? 'WEOS budget estimate' : 'WEOS package amount'},
      ...(latest?.notes || []).map(value => ({label:'Estimate note',value})),
      ...(latest?.layoutOnly || (price == null && latest?.svg && (casement || fourTrackBudget)) ? [{label:'Drawing note',value:'Base layout only; selected glass or add-ons need confirmation.'}] : [])
    ];
    const row = {
      productName:name, savedProductName:name, productType:'Aluminium Windows', category:'Aluminium Windows',
      productId:series || key, calculatorId:key, pageUrl, area:`${sel.width} × ${sel.height} mm`,
      qty:sel.qty, pricePending:price == null, exactAmount:price ?? 0, amount:price == null ? 'Price pending' : format(price),
      range:{min:price ?? 0,max:price ?? 0}, details,
      weosWindow:{page:key,selection:sel,basis:price == null ? 'pending' : latest.basis, drawing:latest?.savedDrawing || '', serviceScope:latest?.serviceScope, localQuote:latest?.localQuote || null}
    };
    if (edit) { s.update(activeEdit.itemId,row); s.clearEditing(); } else s.add(row);
    syncButtonAndQuoteLink();
    status.textContent = edit ? 'Window updated in My Estimate.' : 'Window added to My Estimate.';
  });
  document.addEventListener('wm-weos-edit-window', () => { if (editFromStore()) schedule(); });
  migrateDrafts();
  function start() {
    const editing = editFromStore();
    syncPresetAxes();
    syncButtonAndQuoteLink();
    if (!editing && page && 'IntersectionObserver' in window) {
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        observer.disconnect();
        window.trackMatchedCalculatorView?.(series, name);
        if (!requested) schedule();
      }, { rootMargin: '160px' });
      observer.observe(root);
    } else schedule();
  }
  if (root.dataset.cataloguePage) {
    add.disabled = true;
    status.textContent = paintQuickLayout() ? 'Layout ready. Loading window options and price…' : 'Loading window series and prices…';
    Promise.all([loadCatalogue(), window.woodenMaxWindowCountry?.() || Promise.resolve('IN')]).then(([loaded,country]) => {
      if (loaded) {
        marketCountry = country || 'IN';
        const marketField = field('market');
        if (marketField) { marketField.disabled = true; marketField.closest('label').hidden = true; }
      }
      if (root.dataset.keepLegacy) {
        if (!loaded) return;
        const previous = root.parentElement.querySelector('[data-wm-legacy-window]');
        if (previous) { previous.hidden = true; root.parentElement.classList.add('wm-window-catalogue-active'); }
        root.hidden = false;
        initialLayout?.remove();
        initialLayout = null;
      }
      if (loaded) connectWindowCards();
      start();
    });
  } else start();
})();
