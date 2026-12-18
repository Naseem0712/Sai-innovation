/* The customer estimate is rendered locally as a real PDF. No browser printing,
 * network upload of customer data, or factory/cut-list information. */
(function (root) {
  'use strict';
  var W = 595.28, H = 841.89, M = 43, CW = W - 2 * M, BOTTOM = 62;
  var WOODENMAX_URL = 'https://woodenmax.in/';
  var ALLUKRAFT_URL = 'https://allukraft.com/';
  var PRODUCT_HUBS = [
    ['Windows', 'aluminium-windows'], ['Pergolas', 'pergola'], ['Railings', 'glass-railing'],
    ['Grills', 'grills'], ['Louvers', 'metal-louvers'], ['Shower Partitions', 'shower-partitions']
  ];
  var COVER_SPECS = [
    ['Glass', /^(glass|glazing|glass type|glass specification)$/i],
    ['Profile series', /^(profile series|series)$/i],
    ['Profile details', /^(extrusion|profile|frame|track section|outer frame|glass sash profile|sash section|interlock profile)$/i],
    ['Seals', /^(seals?|brush(?: seals?)?|gaskets?|epdm(?: gaskets?)?|weather seals?)$/i],
    ['Finish', /^(finish|exterior finish|coating)$/i]
  ];
  var LOGO_URL = '/images/allukraft-quote-logo.png';
  var MONEY = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var date = function (d) { return d.toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}); };
  var money = function (amount, currency) {
    if (!currency || currency === 'INR') return 'INR ' + MONEY.format(amount);
    return currency + ' ' + new Intl.NumberFormat('en', {style:'currency',currency:currency,currencyDisplay:'code'})
      .format(amount).replace(currency,'').trim();
  };
  var clean = function (s) {
    return String(s == null ? '' : s).normalize('NFC').replace(/\s+/g, ' ').trim();
  };
  var paise = function (n) { return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0; };
  var textSource = function (line) {
    return clean(line).replace(/₹/g,'INR ').replace(/→/g,' > ').replace(/≤/g,'up to ').replace(/≥/g,'at least ');
  };
  var AREA = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var MM_PER_UNIT = {mm:1,cm:10,m:1000,in:25.4,inch:25.4,inches:25.4,ft:304.8,feet:304.8};
  function coverSelections (lines) {
    return COVER_SPECS.map(function (spec) {
      var values = new Map();
      var profileRows = spec[0] === 'Profile details';
      var profileRoles = new Map();
      lines.forEach(function (line) {
        (line.details || []).forEach(function (row) {
          var value = clean(row.value), label = clean(row.label);
          if (!spec[1].test(label) || !value) return;
          if (spec[0] === 'Profile series') value = value.replace(/\s*mm\s+serjes\s+domal/i, ' mm Domal');
          if (profileRows) value = label + ' ' + value;
          var key = value.toLowerCase();
          if (!values.has(key)) values.set(key, value);
          if (profileRows && !profileRoles.has(label.toLowerCase())) profileRoles.set(label.toLowerCase(), value);
        });
      });
      var limit = profileRows ? 4 : 5;
      var ordered = profileRows ? new Set([...profileRoles.values(), ...values.values()]) : values.values();
      return [spec[0], Array.from(ordered).slice(0, limit), values.size > limit];
    }).filter(function (spec) { return spec[1].length; });
  }

  function openingDimensions (value) {
    var m = clean(value).match(/^([\d,.]+)\s*(mm|cm|m|inches|inch|in|ft|feet)?\s*[×x]\s*([\d,.]+)\s*(mm|cm|m|inches|inch|in|ft|feet)$/i);
    if (!m) return null;
    return [parseFloat(m[1].replace(/,/g,'')) * MM_PER_UNIT[(m[2] || m[4]).toLowerCase()],
      parseFloat(m[3].replace(/,/g,'')) * MM_PER_UNIT[m[4].toLowerCase()]];
  }
  function windowOpening (line) {
    if (!line.telescopic && !line.isGate && !line.isFolding && !/\bwin(?:dow|dows)\b/i.test(clean(line.category) + ' ' + clean(line.name))) return null;
    var rows = line.details || [];
    var labelled = rows.find(function (row) {
      return /^(opening size|size|dimensions|window size|area \/ size)$/i.test(clean(row.label)) && openingDimensions(row.value);
    });
    var dims = [Number(line.openingWidthMm), Number(line.openingHeightMm)];
    var valid = function (d) { return d && d.every(function (n) { return Number.isFinite(n) && n > 0; }); };
    var fallback = labelled && openingDimensions(labelled.value) || openingDimensions(line.area);
    if (!valid(dims)) dims = fallback;
    if (!valid(dims)) return null;
    var area = dims[0] * dims[1] / 92903.04;
    var size = [labelled?.value, line.area].find(function (value) {
      var pair = openingDimensions(value);
      return valid(pair) && pair.every(function (n, index) { return Math.abs(n - dims[index]) < 1; });
    });
    size = size ? clean(size) : dims.map(function (v) { return String(Math.round(v * 100) / 100); }).join(' × ') + ' mm';
    return {size:size, area:area};
  }

  var TERMS = [
    ['Scope & final measurements', 'This is a budget estimate based on the sizes and selections entered. Final sizes, fit, specifications and scope must be approved after the site check before fabrication. If the customer approves manufacture to their own sizes, any resulting resizing or rework is quoted separately.'],
    ['Validity & price revision', 'Prices are valid for 7 days from the quote date and may be revised at order confirmation if aluminium or glass rates change.'],
    ['Tax', 'Line amounts are before GST. GST at 18% is calculated separately in the totals. This quotation is not a tax invoice.'],
    ['Transport', 'Road freight is charged at actuals unless the confirmed basic order value is at least INR 15 lakh and the site is within 1,000 km by road from our Hyderabad branch. Both conditions must be met.'],
    ['Payment', '50% advance on order confirmation, 40% before dispatch when materials are ready, and 10% after installation. Use payment details supplied with the confirmed quotation.'],
    ['Delivery & installation', 'The standard indicative lead time is 3-4 weeks from final measurement, design approval and agreed advance. Confirm the programme and site readiness before dispatch. Installation and standard hardware, gaskets and perimeter sealant are included where applicable to the selected product unless otherwise stated.'],
    ['Civil work & site access', 'Client scope includes ready openings, concrete, masonry, stone, tile, plaster, paint, high-rise scaffolding and electrical provisions unless explicitly quoted. Drilling into existing finishes may expose weak bonding, voids or cracks; repairs due to these existing conditions are outside the quoted scope.'],
    ['Opening variations', 'Minor variations up to 5 mm may be accommodated where the approved installation permits. Larger differences need rectification or written approval to fabricate to the smallest verified opening. Additional civil gap filling and finishing are client scope.'],
    ['Warranty & service', 'Standard site terms cover profile manufacturing defects for 10 years, eligible hardware for 5 years and rubber gaskets for 2 years, unless the confirmed product terms specify otherwise. Any coating warranty and service period will be stated in the confirmed quote. Glass breakage in transit or after installation is not covered under product warranty.'],
    ['Handover & changes', 'The customer arranges safe storage and protection after signed site handover. Any later changes, accidental damage repairs or replacements require approval of the revised price and schedule.'],
    ['Jurisdiction', 'Hyderabad jurisdiction applies.']
  ];

  function drawingPng (src) {
    if (typeof src !== 'string' || src.length > 100000 || !/^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(src)) {
      return Promise.resolve(null);
    }
    return new Promise(function (resolve) {
      var img = new Image();
      var timeout = setTimeout(function () { resolve(null); }, 2000);
      function done (result) { clearTimeout(timeout); resolve(result); }
      img.onerror = function () { done(null); };
      img.onload = function () {
        try {
          var ratio = img.naturalWidth / img.naturalHeight;
          if (!Number.isFinite(ratio) || ratio <= 0) return done(null);
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(960 * Math.min(1, ratio)));
          canvas.height = Math.max(1, Math.round(canvas.width / ratio));
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          done(canvas.toDataURL('image/png'));
        } catch (_) { done(null); }
      };
      img.src = src;
    });
  }

  function referencePhotoJpg (url) {
    if (!/^\/images\/products\/iron-gates\/(?:cnc-[a-z0-9-]+|(?:single|double)-swing-ms-gate-[a-z0-9-]+)\.webp$/.test(url || '')) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var img = new Image();
      var timeout = setTimeout(function () { resolve(null); }, 3500);
      function done (value) { clearTimeout(timeout); resolve(value); }
      img.onerror = function () { done(null); };
      img.onload = function () {
        try {
          var scale = Math.min(1, 720 / Math.max(img.naturalWidth, img.naturalHeight));
          var canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
          var ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          done(canvas.toDataURL('image/jpeg', .84));
        } catch (_) { done(null); }
      };
      img.src = url + '?v=20261216-photo';
    });
  }

  async function create (input, pdf) {
    if (!input || !Array.isArray(input.lines) || !input.lines.length) throw new Error('No estimate items');
    var lines = input.lines;
    var hasGates = lines.some(function (line) { return line.isGate; });
    var onlyGates = lines.every(function (line) { return line.isGate; });
    var hasTelescopicDelivery = lines.some(function (line) { return line.telescopicDeliveryOnly; });
    var onlyTelescopic = lines.every(function (line) { return line.telescopic; });
    var exported = lines.filter(function (r) { return r.serviceScope === 'supply_only'; });
    var allExport = exported.length === lines.length;
    var mixedScope = exported.length > 0 && !allExport;
    var displayCurrency = allExport && exported[0].localQuote?.currency;
    if (!displayCurrency || !/^[A-Z]{3}$/.test(displayCurrency) ||
        lines.some(function (r) { return r.localQuote?.currency !== displayCurrency || !(r.localQuote?.amount > 0); })) displayCurrency = 'INR';
    var customer = input.customer || {};
    var now = input.date || new Date();
    var quoteNo = clean(input.number);
    var valid = date(new Date(now.getTime() + 7 * 86400000));
    var documentPdf = await pdf.PDFDocument.create();
    var normal = await documentPdf.embedFont(pdf.StandardFonts.Helvetica);
    var strong = await documentPdf.embedFont(pdf.StandardFonts.HelveticaBold);
    var black = pdf.rgb(.07,.09,.12), mute = pdf.rgb(.30,.34,.39);
    var border = pdf.rgb(.77,.79,.82), light = pdf.rgb(.95,.96,.97);
    var accent = pdf.rgb(.05,.27,.50);
    var logo = null;
    try {
      // Ship the official logo on WoodenMax itself. A lost asset must not block the quote.
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, 2500);
      try {
        var response = await fetch(LOGO_URL, {signal:controller.signal});
        if (response.ok) logo = await documentPdf.embedPng(await response.arrayBuffer());
      } finally { clearTimeout(timer); }
    } catch (_) { /* text lockup remains available offline */ }
    var page, y, pageTitle, count = 0;
    var scratch;
    function context () {
      if (!scratch) scratch = document.createElement('canvas');
      return scratch.getContext('2d');
    }
    function sizeOf (str, size, font) {
      try { return font.widthOfTextAtSize(str, size); }
      catch (_) {
        var ctx = context();
        ctx.font = (font === strong ? '700 ' : '') + size + 'px sans-serif';
        return ctx.measureText(str).width;
      }
    }
    function wrap (value, width, size, font) {
      var out = [], current = '';
      textSource(value).split(' ').forEach(function (word) {
        var trial = current ? current + ' ' + word : word;
        if (sizeOf(trial, size, font) <= width) return void (current = trial);
        if (current) out.push(current);
        current = '';
        Array.from(word).forEach(function (ch) {
          if (current && sizeOf(current + ch, size, font) > width) {
            out.push(current);
            current = '';
          }
          current += ch;
        });
      });
      if (current) out.push(current);
      return out;
    }
    async function ink (value, x, base, size, font, colour) {
      var str = textSource(value);
      if (!str) return;
      try { page.drawText(str, {x:x,y:base,size:size,font:font,color:colour || black}); }
      catch (_) {
        // Preserve names/addresses outside the built-in PDF font's alphabet.
        var width = sizeOf(str, size, font) + 4;
        var canvas = document.createElement('canvas');
        canvas.width = Math.ceil(width * 3);
        canvas.height = Math.ceil(size * 5);
        var ctx = canvas.getContext('2d');
        ctx.scale(3, 3);
        ctx.font = (font === strong ? '700 ' : '') + size + 'px sans-serif';
        ctx.fillStyle = '#171b22';
        ctx.fillText(str, 1, size);
        var png = await documentPdf.embedPng(canvas.toDataURL('image/png'));
        page.drawImage(png, {x:x,y:base + size - canvas.height / 3,width:canvas.width / 3,height:canvas.height / 3});
      }
    }
    function rule (at, from, width) {
      page.drawLine({start:{x:from || M,y:at},end:{x:(from || M) + (width || CW),y:at},thickness:.65,color:border});
    }
    async function link (label, url, x, base, size, font) {
      await ink(label, x, base, size, font, accent);
      var width = sizeOf(label, size, font);
      page.drawLine({start:{x:x,y:base-1.5},end:{x:x+width,y:base-1.5},thickness:.5,color:accent});
      var annotation = documentPdf.context.obj({
        Type:'Annot', Subtype:'Link', Rect:[x,base-3,x+width,base+size],
        Border:[0,0,0], A:{Type:'Action',S:'URI',URI:pdf.PDFString.of(url)}
      });
      page.node.addAnnot(documentPdf.context.register(annotation));
    }
    async function start (title, cover) {
      page = documentPdf.addPage([W,H]);
      pageTitle = title;
      ++count;
      var brandX = M;
      if (logo) {
        var mark = logo.scaleToFit(cover ? 104 : 49, cover ? 62 : 27);
        page.drawImage(logo,{x:M,y:H-(cover ? 102 : 61),width:mark.width,height:mark.height});
        brandX += (cover ? 122 : 62);
      }
      await ink('ALLUKRAFT™', brandX, H-50, cover ? 22 : 15, strong);
      if (cover) {
        await ink('Engineered Aluminium & Glass Solutions', brandX, H-67, 10, strong);
        await ink('The premium brand of WoodenMax Architectural Elements', brandX, H-83, 9, normal);
        await ink('5-7-411/413, Aaghapura, Nampally, Hyderabad, Telangana 500001', brandX, H-97, 8.5, normal);
        await ink('+91 78953 28080  |  info@allukraft.com', brandX, H-111, 9, normal);
        await ink('GSTIN: 36ARWPA9740L1Z3', brandX, H-125, 9, strong);
        await link('allukraft.com', ALLUKRAFT_URL, brandX, H-141, 9, strong);
        await link('woodenmax.in', WOODENMAX_URL, brandX+83, H-141, 9, strong);
      } else {
        await ink('Quote: ' + quoteNo, W-M-160, H-46, 9, strong);
        await ink(date(now), W-M-160, H-61, 8, normal, mute);
      }
      y = cover ? H - 154 : H - 76;
      rule(y);
      y -= 24;
      await ink(title, M, y, 15, strong);
      y -= 19;
      rule(48);
      await ink('AlluKraft™  |  Budget quotation  |  ' + quoteNo, M, 34, 7.5, normal, mute);
      await link('woodenmax.in', WOODENMAX_URL, W-M-133, 34, 7.5, strong);
      await ink('Page ' + count, W-M-33, 34, 7.5, normal, mute);
    }
    async function need (height) {
      if (y - height < BOTTOM) await start(pageTitle.replace(/ \(continued\)$/, '') + ' (continued)', false);
    }
    async function paragraph (value, opts) {
      opts = opts || {};
      var size = opts.size || 10, x = opts.x || M, w = opts.width || CW;
      var font = opts.bold ? strong : normal;
      var ls = wrap(value, w, size, font);
      for (var i = 0; i < ls.length; i++) {
        await need(size + 5);
        await ink(ls[i], x, y, size, font, opts.muted ? mute : black);
        y -= size + 4;
      }
    }

    documentPdf.setTitle('AlluKraft™ Budget Quotation ' + quoteNo);
    documentPdf.setAuthor('AlluKraft™');
    await start('Budget Quotation', true);
    await paragraph('Quote No. ' + quoteNo + '   |   Date: ' + date(now) + '   |   Valid through: ' + valid, {bold:true});
    y -= 11;
    await paragraph('To: ' + (clean(customer.name) || 'Customer'), {bold:true});
    await paragraph([customer.role, customer.mobile, customer.email].map(clean).filter(Boolean).join('  |  '));
    var pin = clean(customer.pincode);
    var place = [customer.city, customer.district].map(function (value) {
      var v = clean(value);
      return /^\d{6}$/.test(pin) && v.endsWith('(' + pin + ')')
        ? clean(v.slice(0, -8)) : v;
    });
    var location = [customer.address, customer.area, place[0], place[1], customer.state, pin]
      .flatMap(function (v) { return clean(v).split(','); }).map(clean).filter(function (v, i, fields) {
        return v && fields.findIndex(function (other) { return other.toLowerCase() === v.toLowerCase(); }) === i;
      }).join(', ');
    if (location) await paragraph('Project / Site: ' + location);
    if (exported.length) await paragraph(allExport
      ? 'Export supply only. Installation outside India is not provided.'
      : 'This estimate contains domestic and export lines. Export lines are supply only.', {bold:true});
    if (hasTelescopicDelivery) await paragraph('Outside Telangana: delivery only. Local fitting by the customer; fixing guide, video and phone support from WoodenMax.', {bold:true});
    y -= 12;
    await paragraph('About AlluKraft™', {bold:true,size:11});
    await paragraph(onlyGates
      ? 'WoodenMax Architectural Elements designs and manufactures made-to-measure iron gates and privacy screens.'
      : 'AlluKraft™ is the premium brand of WoodenMax Architectural Elements. We design and manufacture made-to-measure architectural systems for homes and commercial spaces.', {size:9});
    y -= 4;
    await paragraph('Explore our product range', {bold:true,size:9});
    var hubX = M;
    for (var h = 0; h < PRODUCT_HUBS.length; h++) {
      var hub = PRODUCT_HUBS[h];
      var hubWidth = sizeOf(hub[0], 9, strong);
      if (hubX + hubWidth > W - M) { y -= 15; hubX = M; }
      await need(14);
      await link(hub[0], WOODENMAX_URL + 'products/' + hub[1], hubX, y, 9, strong);
      hubX += hubWidth + 18;
    }
    y -= 29;
    await paragraph('Description of products', {bold:true,size:13});
    var groups = new Map();
    lines.forEach(function (line) {
      var key = clean(line.category) || 'Products';
      var group = groups.get(key) || {count:0, names:new Set()};
      group.count++;
      group.names.add(clean(line.name) || 'Product');
      groups.set(key,group);
    });
    var coverSpecs = coverSelections(lines);
    if (coverSpecs.length) {
      await paragraph('Selected specifications (vary by item)', {bold:true,size:9});
      for (var r = 0; r < coverSpecs.length; r++) {
        var row = coverSpecs[r];
        await paragraph(row[0] + ': ' + row[1].join('; ') + (row[2] ? '; see design schedule for the rest.' : '.'), {size:9});
      }
      y -= 6;
    }
    var summary = Array.from(groups.entries());
    for (var g = 0; g < summary.length; g++) {
      var data = summary[g];
      await need(31);
      await paragraph((g + 1) + '. ' + data[0] + ' (' + data[1].count + (data[1].count === 1 ? ' configuration)' : ' configurations)'), {bold:true});
      var names = Array.from(data[1].names);
      await paragraph(names.slice(0, 8).join('; ') + (names.length > 8 ? '; see the design schedule for more.' : '.'), {size:9});
      y -= 6;
    }
    await paragraph('See the design schedule for the full profiles, hardware, sizes and options per item.', {size:9,muted:true});

    var subtotal = 0, domesticSubtotal = 0, exportSubtotal = 0, customCount = 0, indicativeCount = 0, pricedCount = 0;
    for (var offset = 0; offset < lines.length; offset += 2) {
      await start('Design / Specifications / Value', false);
      for (var j = offset; j < Math.min(offset + 2, lines.length); j++) {
        var line = lines[j];
        var estimate = line.pending && !line.pricePending && displayCurrency === 'INR' ? paise(line.estimateAmount) : 0;
        var isCustom = !!line.pricePending || (!!line.pending && !(estimate > 0));
        var amt = estimate || paise(displayCurrency === 'INR' ? line.amount : line.localQuote.amount);
        if (isCustom) customCount++;
        else {
          if (estimate > 0) indicativeCount++;
          subtotal += amt; pricedCount++;
          if (line.serviceScope === 'supply_only') exportSubtotal += amt;
          else domesticSubtotal += amt;
        }
        var rowX = M + 224;
        var specLines = [];
        var seen = new Set();
        var opening = clean(line.area);
        var measured = windowOpening(line);
        var hasOpening = false;
        var notes = [];
        if (measured) {
          var qty = Number(line.qty) || 1;
          specLines.push(['Opening size', measured.size]);
          specLines.push([qty > 1 ? (line.telescopic || line.isGate || line.isFolding ? 'Area per opening' : 'Area per window') : 'Area', AREA.format(measured.area) + ' sq ft']);
          if (qty > 1) specLines.push(['Total area', AREA.format(measured.area * qty) + ' sq ft']);
        }
        (line.details || []).forEach(function (entry) {
          var label = clean(entry.label);
          var value = clean(entry.value);
          var l = label.toLowerCase(), v = value.toLowerCase();
          if (!value || entry.internal === true || /^(product|category|price status|indicative budget \(before gst\)|wastage cost|panel \/ base cost)$/.test(l) ||
              /^(?:(?:workshop|factory|glass|profile|stock)\s+)?(?:cut(?:ting)?[ -]?(?:list|plan|schedule|lengths?)|cut[ -]?sizes?|stock nesting|offcuts?)(?:\b|$)/i.test(label || value) ||
              (/^infill\s+\d/i.test(l) && /\b\d+\s*pcs?\s*[×x]/i.test(value))) return;
          if (l === 'profile series') value = value.replace(/\s*mm\s+serjes\s+domal/i, ' mm Domal');
          if (/^(quantity|qty)$/.test(l) && v === clean(line.qty || '1').toLowerCase()) return;
          if (measured && (/^(area|area per window|area \(per window\)|total area)$/.test(l) ||
              (/^(area \/ size|size|dimensions|opening size|window size)$/.test(l) && openingDimensions(value)))) return;
          if (/^(area|area \/ size|size|opening size)$/.test(l) && v === opening.toLowerCase()) {
            if (hasOpening) return;
            hasOpening = true;
          }
          var key = l + ':' + v;
          if (seen.has(key)) return;
          seen.add(key);
          if (l === 'estimate note') { notes.push(value); return; }
          if (label && v.startsWith(l + ' · ')) value = clean(value.slice(label.length + 3));
          specLines.push([label, value]);
        });
        if (!measured && opening && !hasOpening) specLines.unshift(['Area / Size', opening]);
        if (notes.length) specLines.push([notes.length > 1 ? 'Estimate notes' : 'Estimate note', notes.join(' ')]);
        if (!specLines.length) specLines.push(['', 'See the selected calculator configuration for details.']);
        var visual = await Promise.all([drawingPng(line.drawing), referencePhotoJpg(line.referencePhoto)]);
        var drawing = visual[0] ? await documentPdf.embedPng(visual[0]) : null;
        var photo = visual[1] ? await documentPdf.embedJpg(visual[1]) : null;
        var scaled = drawing ? drawing.scaleToFit(204, photo ? 107 : 195) : null;
        var photoSize = photo ? photo.scaleToFit(204, 115) : null;
        var visualHeight = (scaled ? scaled.height + 2 : 32) + (photoSize ? photoSize.height + 22 : 0);
        var title = 'Item ' + (j + 1) + '  |  ' + (line.name || 'Product');
        var wrappedTitle = wrap(title, CW - 18, 11, strong);
        var labelWidth = 94;
        function specWrap (spec) {
          return [
            spec[0] ? wrap(spec[0] + ':', labelWidth - 8, 9, strong) : [],
            wrap(spec[1], CW - 232 - (spec[0] ? labelWidth : 0), 9, normal)
          ];
        }
        var wrappedSpecs = specLines.map(specWrap);
        var specCount = wrappedSpecs.reduce(function (n, spec) { return n + Math.max(spec[0].length, spec[1].length); }, 0);
        var expected = Math.max(visualHeight, specCount*13 + 13) + wrappedTitle.length*15 + 69;
        await need(Math.min(line.isGate ? 410 : 300, expected));
        page.drawRectangle({x:M,y:y-18,width:CW,height:22,color:light});
        await ink('DESIGN', M+8,y-10,8,strong);
        await ink('SPECIFICATIONS',rowX,y-10,8,strong);
        y -= 32;
        await paragraph(title, {bold:true,size:11,x:M+8,width:CW-16});
        var amountLabel = isCustom ? (line.pricePending ? 'PRICE PENDING' : 'CUSTOM QUOTATION')
          : (estimate > 0 ? 'ESTIMATED AMOUNT: ' : 'AMOUNT: ') + money(amt/100,displayCurrency);
        await ink('QTY: ' + (line.qty || '1'), M+8,y,10,strong);
        await ink(amountLabel, W-M-8-sizeOf(amountLabel,11,strong),y,11,strong);
        y -= 14;
        y -= 5;
        var floor = y - visualHeight;
        if (drawing) {
          page.drawImage(drawing,{x:M+8+(204-scaled.width)/2,y:y-scaled.height+5,width:scaled.width,height:scaled.height});
        } else {
          await ink('Drawing not included for this configuration',
            M+8,y-8,8,normal,mute);
        }
        if (photo) {
          var photoY = y - (scaled ? scaled.height + 9 : 37);
          await ink('Design reference photo', M+8,photoY,8,strong);
          page.drawImage(photo,{x:M+8+(204-photoSize.width)/2,y:photoY-5-photoSize.height,width:photoSize.width,height:photoSize.height});
        }
        var originalPage = page;
        for (var k = 0; k < wrappedSpecs.length; k++) {
          var lns = wrappedSpecs[k];
          var countLines = Math.max(lns[0].length, lns[1].length);
          for (var rowIndex = 0; rowIndex < countLines; rowIndex++) {
            await need(13);
            if (lns[0][rowIndex]) await ink(lns[0][rowIndex], rowX,y,9,strong);
            if (lns[1][rowIndex]) await ink(lns[1][rowIndex], rowX+(lns[0].length ? labelWidth : 0),y,9,normal);
            y -= 13;
          }
        }
        if (page === originalPage) y = Math.min(y, floor);
        y -= 9;
        rule(y);
        y -= 22;
      }
    }

    await need(customCount || indicativeCount ? 126 : 86);
    var gst = Math.round(domesticSubtotal * .18), total = subtotal + gst;
    await paragraph('Totals', {bold:true,size:13});
    if (pricedCount && allExport) {
      await paragraph('Export supply subtotal: ' + money(exportSubtotal/100,displayCurrency), {bold:true});
      await paragraph('Delivery, insurance, destination duties and any applicable taxes are excluded.', {size:9,muted:true});
    } else if (pricedCount && mixedScope) {
      await paragraph('Domestic subtotal incl. GST, before freight: ' + money((domesticSubtotal+gst)/100), {bold:true});
      await paragraph('Export supply subtotal, before delivery and duties: ' + money(exportSubtotal/100), {bold:true});
      await paragraph('Domestic and export scopes are shown separately.', {size:9,muted:true});
    } else if (pricedCount) {
      await paragraph((customCount ? 'Subtotal for listed amounts before GST: ' : 'Subtotal before GST: ') + money(subtotal/100));
      await paragraph('GST (18%): ' + money(gst/100));
      await paragraph((customCount ? 'Estimate incl. GST for items with listed amounts: '
        : indicativeCount ? 'Project estimate incl. GST, before freight: '
        : 'Grand total incl. GST, before applicable freight: ') + money(total/100), {bold:true});
    }
    if (indicativeCount) {
      await paragraph('Amounts marked Estimated are for planning. Final dimensions, specification and pricing are confirmed before order.', {size:9,muted:true});
    }
    if (customCount) {
      await paragraph(lines.some(function (line) { return line.pricePending; })
        ? 'Items marked Price pending or Custom quotation will be priced separately after specification review.'
        : 'Items marked Custom quotation will be priced separately after specification review.', {size:9,muted:true});
    }

    await start('Terms & Conditions', false);
    for (var t = 0; t < TERMS.length; t++) {
      await need(36);
      await paragraph((t + 1) + '. ' + TERMS[t][0], {size:10,bold:true});
      var clause = TERMS[t][1];
      if (allExport && TERMS[t][0] === 'Tax') clause = 'Export documentation and any taxes or duties applicable to the destination are excluded from this budget estimate. This is not a tax invoice.';
      if (allExport && TERMS[t][0] === 'Transport') clause = 'International packing, freight and insurance are excluded unless itemised in a confirmed quotation.';
      if (allExport && TERMS[t][0] === 'Payment') clause = 'Export payment stages and delivery terms are specified in the confirmed quotation before production.';
      if (input.estimateOnly && !allExport && TERMS[t][0] === 'Payment') clause = 'This estimate is for planning and site measurement, not a request for payment. Final pricing and payment terms will be agreed with the customer on the confirmed quotation after the site visit.';
      if (allExport && TERMS[t][0] === 'Delivery & installation') clause = 'Export is supply only. We do not provide site installation outside India. The buyer arranges a local installer; dispatch timing is agreed against the final approved drawings and payment.';
      if (allExport && TERMS[t][0] === 'Civil work & site access') clause = 'Site measurements, ready openings, local fixing and all installation work are in the buyer’s scope.';
      if (allExport && TERMS[t][0] === 'Opening variations') clause = 'Confirm finished opening dimensions and local fitting allowances prior to releasing the order for fabrication.';
      if (TERMS[t][0] === 'Delivery & installation' && onlyTelescopic) {
        clause = 'On-site fitting in Telangana is included only as separately listed. For delivery-only lines, the customer arranges local fitting and WoodenMax provides a fixing guide and support by video and phone. Freight and site preparation are confirmed separately.';
      } else if (TERMS[t][0] === 'Delivery & installation' && hasTelescopicDelivery) {
        clause += ' Telescopic delivery-only items outside Telangana include a fixing guide and support by video and phone, not on-site fitting.';
      }
      if (onlyGates && TERMS[t][0] === 'Delivery & installation') clause = 'Gate supply and installation follow the line items in this budget quotation. Installation is not included unless separately listed. Site measurements and readiness are confirmed before manufacture; the customer arranges all concrete and civil work.';
      else if (hasGates && TERMS[t][0] === 'Delivery & installation') clause += ' Gate installation is included only when separately listed; concrete and civil works are not included.';
      if (hasGates && TERMS[t][0] === 'Warranty & service') clause = 'Warranty for each configured product, including gates, hardware and finish, is stated in the confirmed quotation.';
      if (mixedScope && TERMS[t][0] === 'Delivery & installation') clause += ' Export lines are supply only; no installation outside India.';
      await paragraph(clause, {size:9});
      y -= 5;
    }
    await need(62);
    y -= 15;
    rule(y, M, 195);
    rule(y, W-M-195, 195);
    y -= 16;
    await ink('For ALLUKRAFT™ / Authorised Signatory', M,y,9,strong);
    await ink('Customer Acceptance',W-M-195,y,9,strong);

    var safe = function (s) { return clean(s).replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]+/g, '-').slice(0,85).replace(/[. -]+$/g,''); };
    return {bytes:await documentPdf.save(), filename:(safe(customer.name) || 'Customer') + ' - ' + (safe(quoteNo) || 'Estimate') + '.pdf'};
  }
  root.AlluKraftQuotePdf = {create:create};
})(window);
