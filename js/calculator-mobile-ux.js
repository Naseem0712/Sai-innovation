/**
 * Calculator Mobile UX — v2
 *
 * Wires the new patterns introduced in css/calculator-mobile-ux.css:
 *
 * • Live-updating sticky bottom price bar
 * • Add-to-Cart from the calculator (multi-item)
 * • Bottom-sheet "Quote Cart"
 * • Gated lead form modal (intent = "exact" | "export-pdf")
 * • Download a locally generated AlluKraft customer quotation PDF
 *
 * The original calculator engine (js/calculator/*) is untouched —
 * we observe its output (`#calc-result-total`, `#calc-area-display`,
 * and visible `.calc-price-row` items) and never write to its state.
 *
 * Quote state lives in js/quote-store.js, which must load first. A saved item
 * is frozen at save time: printing and emailing show exactly what the customer
 * saved, never what the calculator currently displays.
 */
(function () {
 'use strict';

 if (window.__wmCalcMobileUxLoaded) {
 if (window.WoodenMaxQuote && typeof window.WoodenMaxQuote.refresh === 'function') {
 window.WoodenMaxQuote.refresh();
 }
 return;
 }
 window.__wmCalcMobileUxLoaded = true;

 // ---------- Constants ----------
 var BODY_FLAG = 'has-calc-sticky-bar';
 var BAR_VISIBLE = 'is-visible';
 var SHEET_OPEN = 'is-open';
 var sheetReturnFocusEl = null;
 var MODAL_OPEN = 'is-open';
 var PLACEHOLDER_CLS = 'is-placeholder';
 var COMPANY_UPI_ID = 'finilexnaseem-3@okicici';

 /** User-facing copy — project estimate, not e-commerce cart. */
 var compactTelescopic = document.body && document.body.classList.contains("wm-telescopic-live-page");
 var UI = {
 fabLabel: 'My Estimate',
 sheetTitle: 'My Project Estimate',
 viewEstimate: compactTelescopic ? 'My Estimate' : 'View My Project Estimate',
 saveConfig: 'Save to My Project Estimate',
 saveSticky: compactTelescopic ? 'Save' : 'Save to My Estimate',
 saveInline: compactTelescopic ? 'Save to Estimate' : 'Save to My Project Estimate',
 emptyTitle: 'No configurations saved yet',
 emptyBody: 'Configure sizes on any product page, then tap <strong>Save to My Project Estimate</strong>. Items stay saved as you browse — build one combined estimate for windows, shower, mirror, pergola &amp; more.',
 savedHeading: 'Saved configurations',
 addMore: '+ Add configuration',
 toastSaved: 'Saved to your project estimate.',
 toastOpenEstimate: 'Tap <strong>View My Project Estimate</strong> → Download PDF or WhatsApp.',
 };

 var lastTrackedLiveInr = 0;

 // ---------- Tiny utilities ----------
 function $ (sel, root) { return (root || document).querySelector(sel); }
 function $$ (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

 function escapeHtml (s) {
 return String(s == null ? '' : s)
 .replace(/&/g, '&amp;').replace(/</g, '&lt;')
 .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
 .replace(/'/g, '&#39;');
 }

 function parsePriceRange (txt) {
 if (!txt) return { min: 0, max: 0 };
 var parts = String(txt).split(/[–-]/);
 var nums = parts.map(function (p) {
 var n = parseInt(String(p).replace(/[^0-9]/g, ''), 10);
 return isNaN(n) ? 0 : n;
 });
 var min = nums[0] || 0;
 var max = nums[1] != null ? nums[1] : min;
 return { min: min, max: max };
 }

 function readExactInr (el) {
 if (!el) return 0;
 var attr = el.getAttribute && el.getAttribute('data-wm-inr-total');
 if (attr) {
 var n = parseInt(attr, 10);
 if (!isNaN(n) && n > 0) return n;
 }
 var txt = (el.textContent || '').trim();
 if (!txt) return 0;
 var digits = txt.replace(/[^0-9]/g, '');
 if (!digits || /^0+$/.test(digits)) return 0;
 if (/[–-]/.test(txt)) {
 var r = parsePriceRange(txt);
 return Math.round((r.min + r.max) / 2);
 }
 return parseInt(digits, 10) || 0;
 }

 function isExplicitPricePending (it) {
 return it?.pricePending === true || it?.gateEstimate?.pricePending === true;
 }

 function itemExactAmount (it) {
 if (isExplicitPricePending(it)) return 0;
 if (it?.telescopicEstimate?.status === 'measured_quote') return 0;
 if (it && it.weosWindow && it.weosWindow.basis === 'pending') return 0;
 if (it && typeof it.exactAmount === 'number' && it.exactAmount > 0) return it.exactAmount;
 var r = (it && it.range) || parsePriceRange((it && it.amount) || '');
 return Math.round((r.min + r.max) / 2);
 }

 function localWindowAmount (it) {
 var w = it && it.weosWindow;
 var q = w && w.serviceScope === 'supply_only' && w.localQuote;
 return q && /^[A-Z]{3}$/.test(q.currency) && q.currency !== 'INR' &&
   Number.isFinite(q.amount) && q.amount > 0 ? q : null;
 }
 function localWindowMoney (amount, currency) {
 return new Intl.NumberFormat('en', {style:'currency',currency:currency}).format(amount);
 }
 function quoteLocalSummary (items) {
 var rows = (items || []).map(localWindowAmount);
 if (!rows.length || !rows[0] || rows.some(function (r) { return !r || r.currency !== rows[0].currency; })) return null;
 return localWindowMoney(rows.reduce(function (n, row) { return n + row.amount; },0),rows[0].currency);
 }
 function itemIndicativeAmount (it) {
 var w = it && it.weosWindow;
 if (!w || w.basis !== 'pending' || it.productId !== 'minimul') return 0;
 var amount = Number(w.estimateBeforeGst);
 if (Number.isFinite(amount) && amount > 0) return amount;
 // Existing saved estimates used a labelled, formatted INR budget. Only read that
 // specific field; never turn the value into an exact amount or enable booking.
 var row = (it.details || []).find(function (entry) { return /^indicative budget \(before gst\)$/i.test(String(entry.label || '').trim()); });
 var match = row && /^(?:INR|₹)\s*([0-9,]+(?:\.\d{1,2})?)(?=\s|$)/i.exec(String(row.value || '').trim());
 amount = match ? Number(match[1].replace(/,/g,'')) : 0;
 return Number.isFinite(amount) && amount > 0 ? amount : 0;
 }
 function windowEstimateMoney (amount) { return localWindowMoney(amount, 'INR'); }
 function itemAmountLabel (it) {
 if (isExplicitPricePending(it)) return 'Price pending';
 if (it?.telescopicEstimate) {
   var budget = itemExactAmount(it);
   return budget > 0 ? fmtINR(budget) + ' · Estimate' : 'Custom quotation after measurements';
 }
 if (it && it.weosWindow && it.weosWindow.basis === 'pending') {
   var estimate = itemIndicativeAmount(it);
   return estimate > 0 ? windowEstimateMoney(estimate) + ' · Estimate' : 'Custom quotation';
 }
 var local = localWindowAmount(it);
 return local ? localWindowMoney(local.amount,local.currency) : fmtINR(itemExactAmount(it));
 }

 function hasWeosWindow (items) {
 return (items || []).some(function (it) { return it && it.weosWindow; });
 }

 function hasWeosPending (items) {
 return (items || []).some(function (it) { return it && it.weosWindow && it.weosWindow.basis === 'pending'; });
 }

 function weosWindowDrawing (it) {
 var data = it && it.weosWindow && it.weosWindow.drawing;
 // Use an inert image, never inject stored SVG as active markup.
 if (typeof data !== 'string' || data.length > 100000 ||
     !/^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(data)) return '';
 return '<img class="pdf-window-drawing" src="' + data + '" alt="WEOS window elevation and plan" style="display:block;width:100%;max-width:205px;height:auto;object-fit:contain">';
 }

 function cleanStoredProductName (raw) {
 raw = cleanLabel(raw || '').split('|')[0].trim();
 raw = raw
 .replace(/\s*\+.*$/i, '')
 .replace(/\s*\(2026\)\s*$/i, '')
 .replace(/\s*₹[\d,.\s–-]+(\/sqft)?/gi, ' ')
 .replace(/\bprice\b/gi, '')
 .replace(/\s+/g, ' ')
 .trim();
 return raw || 'Product';
 }

 function displayProductName (it) {
 return it && it.weosWindow && it.productId === 'minimul'
   ? 'MINIMUL 14 mm Luxury Sliding Window' : resolveCartProductName(it);
 }

 function specsToDetailRows (specs) {
 return (specs || []).map(function (s) {
 var line = String(s || '');
 var idx = line.indexOf(':');
 if (idx > 0) {
 return { label: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
 }
 return { label: 'Detail', value: line };
 }).filter(function (d) { return d.label && d.value; });
 }

 function hasSubstantiveCartDetails (it) {
 return !!(it && it.details && it.details.length >= 2);
 }

 function ensureCartItemDetails (it) {
 if (!it) return it;
 var copy = Object.assign({}, it);
 if (hasSubstantiveCartDetails(copy)) return copy;
 if (copy.specs && copy.specs.length) {
 copy.details = specsToDetailRows(copy.specs);
 }
 return copy;
 }

 function cartItemPagePath (it) {
 var pageUrl = (it && it.pageUrl) ? String(it.pageUrl) : '';
 if (!pageUrl) return '';
 try {
 return new URL(pageUrl, typeof location !== 'undefined' ? location.origin : 'https://woodenmax.in')
 .pathname.replace(/\.html$/, '').replace(/\/$/, '').toLowerCase();
 } catch (e) {
 return pageUrl.split('?')[0].replace(/\.html$/, '').replace(/\/$/, '').toLowerCase();
 }
 }

 function categoryFromPath (path) {
 path = String(path || '').replace(/\.html$/, '').replace(/\/$/, '').toLowerCase();
 if (path.indexOf('/grills/') >= 0 || /\/grills$/i.test(path)) return 'Safety Grills';
 if (path.indexOf('/pergola/') >= 0 || /\/pergola$/i.test(path)) return 'Pergolas';
 if (path.indexOf('/metal-louvers/') >= 0 || /\/metal-louvers$/i.test(path)) return 'Metal Louvers';
 if (path.indexOf('/shower-partitions/') >= 0) return 'Shower Partitions';
 if (path.indexOf('/telescope-windows/') >= 0) return 'Telescopic Doors';
 if (path.indexOf('/folding-systems/') >= 0) return 'Folding Systems';
 if (path.indexOf('/glass-railing/') >= 0) return 'Glass Railing';
 if (path.indexOf('/mirror-profiles/') >= 0) return 'Mirror Profiles';
 return null;
 }

 function inferCategoryFromItemUrl (pageUrl) {
 if (!pageUrl) return null;
 var path = String(pageUrl);
 try {
 if (path.indexOf('://') >= 0) {
 path = new URL(path, (typeof location !== 'undefined' && location.origin) || 'https://woodenmax.in').pathname;
 }
 } catch (e1) { /* keep raw path */ }
 return categoryFromPath(path);
 }

 function inferCategoryFromPageUrl (pageUrl) {
 var path = pageUrl ? String(pageUrl) : '';
 if (!path && typeof location !== 'undefined') path = location.href || location.pathname || '';
 try {
 if (path.indexOf('://') >= 0) {
 path = new URL(path, (typeof location !== 'undefined' && location.origin) || 'https://woodenmax.in').pathname;
 }
 } catch (e2) { /* keep raw path */ }
 return categoryFromPath(path);
 }

 function isPergolaPage () {
 return inferCategoryFromPageUrl(typeof location !== 'undefined' ? location.href : '') === 'Pergolas';
 }

 function isShowerCalcDom () {
 return !!(document.getElementById('calc-shower-type') || document.getElementById('calc-left-width'));
 }

 function isGrillCartItem (it) {
 if (!it) return false;
 if (it.category && /safety grills/i.test(String(it.category))) return true;
 if (it.grillPerAreaSqFt > 0 || it.grillPerSqftRate > 0 || it.grillTotalAreaSqFt > 0) return true;
 if (it.outerProfile || it.innerProfile || it.pattern || it.gapType || it.coatingFinish) return true;
 var savedPath = cartItemPagePath(it);
 if (savedPath && savedPath.indexOf('/grills/') >= 0) return true;
 return false;
 }

 function resolveCartCategory (it) {
 if (!it) return 'Products';
 if (isGrillCartItem(it)) return 'Safety Grills';
 var fromUrl = inferCategoryFromItemUrl(it.pageUrl);
 if (fromUrl) return fromUrl;
 if (it.pergolaMeta) return 'Pergolas';
 if (it.mirrorMeta && isMirrorCartItem(it)) return 'Mirror Profiles';
 if (it.category && !/^aluminium windows$/i.test(String(it.category).trim())) {
 return it.category;
 }
 if (it.calcSnapshot && it.calcSnapshot.category &&
 !/^aluminium windows$/i.test(String(it.calcSnapshot.category).trim())) {
 return it.calcSnapshot.category;
 }
 return it.category || 'Products';
 }

 function resolveCartProductName (it) {
 if (!it) return 'Product';
 if (it.savedProductName) return cleanStoredProductName(it.savedProductName);
 if (it.productName && !/^product$/i.test(String(it.productName).trim())) {
 return cleanStoredProductName(it.productName);
 }
 if (it.pergolaMeta && it.pergolaMeta.pergolaLineLabel) {
 return cleanStoredProductName(it.pergolaMeta.pergolaLineLabel);
 }
 if (it.mirrorMeta && it.mirrorMeta.pageTitle && /mirror profiles/i.test(String(it.category || ''))) {
 return cleanStoredProductName(it.mirrorMeta.pageTitle);
 }
 if (it.name) return cleanStoredProductName(it.name);
 return 'Product';
 }

 function finalizeCartItemForPrint (it) {
 if (!it) return it;
 var copy = ensureCartItemDetails(it);
 var pname = resolveCartProductName(copy);
 var cat = resolveCartCategory(copy);
 copy.category = cat;
 var details = (copy.details || []).map(function (d) {
 if (!d || !d.label) return d;
 if (d.label === 'Window / product' || d.label === 'Product' || d.label === 'Grill product') {
 return { label: 'Product', value: pname };
 }
 if (d.label === 'Category') return { label: 'Category', value: cat };
 return d;
 });
 if (!details.some(function (d) { return d && d.label === 'Product'; })) {
 details.unshift({ label: 'Product', value: pname });
 }
 if (cat && !details.some(function (d) { return d && d.label === 'Category'; })) {
 details.splice(1, 0, { label: 'Category', value: cat });
 }
 copy.productName = pname;
 copy.details = details;
 copy.specs = details.map(function (d) { return d.label + ': ' + d.value; });
 return copy;
 }

 function attachCartItemIdentity (snap, meta, calc) {
 if (!snap) return snap;
 meta = meta || readProductMeta();
 calc = calc || getCalcContainer();
 var pname = productNameFromCalc(calc, meta);
 if (snap.productName && snap.productName !== 'Product') {
 pname = cleanStoredProductName(snap.productName);
 }
 snap.savedProductName = pname;
 snap.productName = pname;
 snap.category = inferCategoryFromItemUrl(snap.pageUrl) || snap.category || meta.category || 'Products';
 snap.productKey = snap.productKey || meta.key || 'product';
 snap.pageUrl = snap.pageUrl || (typeof location !== 'undefined' ? location.href : '');
 return snap;
 }

 function buildCalcSnapshotFromDom (calc, meta, exact) {
 if (!calc || calc.id === 'wmCatalogCalc' || calc.id === 'product-pricing-root') return null;
 meta = meta || readProductMeta();
 var pname = productNameFromCalc(calc, meta);
 var cat = inferCategoryFromPageUrl(typeof location !== 'undefined' ? location.href : '') ||
 meta.category || 'Products';
 var specRows = isShowerCalcDom() ? buildShowerCalcDetails(calc, exact) : buildStandardWindowCalcDetails(calc, exact);
 var details = mergeDetailRows(
 [{ label: 'Product', value: pname }, { label: 'Category', value: cat }],
 specRows
 );
 return {
 productName: pname,
 category: cat,
 productKey: meta.key || 'product',
 pageUrl: typeof location !== 'undefined' ? location.href : '',
 details: details
 };
 }

 function patchPrintItem (it, patch) {
 return finalizeCartItemForPrint(Object.assign({}, it, patch || {}));
 }

 /**
 * True only when the item was saved from the exact page we are on now.
 *
 * The old version also returned true whenever `productKey` matched. That key
 * falls back to 'product' on most pages (and some pages share a `data-product`
 * outright), so unrelated saved items were treated as "this page" and got
 * overwritten with the live calculator's sizes and rates at print time.
 */
 function livePagePath () {
 if (typeof location === 'undefined') return '';
 return location.pathname.replace(/\.html$/, '').replace(/\/$/, '').toLowerCase();
 }

 function cartItemIsFromLivePage (it) {
 if (!it || typeof location === 'undefined') return false;
 var savedPath = cartItemPagePath(it);
 if (!savedPath) return false;
 return savedPath === livePagePath();
 }

 /**
 * A saved configuration is frozen at save time: the PDF and the email must
 * show exactly what the customer saved, never what the calculator happens to
 * display right now. Only the unsaved live-calc placeholder (`_virtual`) may
 * be rebuilt from the calculator on screen — that item *is* the live state.
 */
 function canRebuildFromLiveCalc (it) {
 return !!(it && it._virtual && cartItemIsFromLivePage(it));
 }

 /**
 * Legacy rows saved before we captured full spec details have nothing to
 * print. Rebuilding those from the DOM is still allowed, but only when the
 * saved page is literally the page on screen.
 */
 function canBackfillFromLiveCalc (it) {
 if (!it) return false;
 if (canRebuildFromLiveCalc(it)) return true;
 return !hasSubstantiveCartDetails(it) && cartItemIsFromLivePage(it);
 }

 function productNameFromCalc (calc, meta) {
 calc = calc || getCalcContainer();
 meta = meta || readProductMeta();
 if (calc && calc.getAttribute('data-product-name')) {
 return cleanLabel(calc.getAttribute('data-product-name'));
 }
 return meta.name || shortProductName(calc, meta);
 }

 function shortProductName (calc, meta) {
 if (calc && calc.getAttribute('data-product-name')) {
 return cleanLabel(calc.getAttribute('data-product-name'));
 }
 var h1 = document.querySelector('.product-detail-hero h1, .cluster-hero h1, .page-window-pro h1, h1');
 var raw = h1 ? h1.textContent : ((meta && meta.name) || document.title || '');
 raw = cleanLabel(raw).split('|')[0].trim();
 raw = raw
 .replace(/\s*\+.*$/i, '')
 .replace(/\s*\(2026\)\s*$/i, '')
 .replace(/\s*₹[\d,.\s–-]+(\/sqft)?/gi, ' ')
 .replace(/\bprice\b/gi, '')
 .replace(/\s+/g, ' ')
 .trim();
 raw = raw.replace(/\baluminium\s+window\b/i, 'Window');
 if (raw.length > 42) raw = raw.split(/\s+/).slice(0, 4).join(' ');
 return raw || 'Product';
 }

 function calcSelectDetail (id, label) {
 var sel = document.getElementById(id);
 if (!sel || sel.tagName !== 'SELECT' || !sel.options || sel.selectedIndex < 0) return null;
 var v = cleanLabel(sel.options[sel.selectedIndex].textContent);
 if (!v || /^select/i.test(v)) return null;
 return { label: label, value: v };
 }

 function calcCheckboxDetail (id, label) {
 var cb = document.getElementById(id);
 if (!cb || cb.type !== 'checkbox') return null;
 return { label: label, value: cb.checked ? 'Yes' : 'No' };
 }

 function mergeDetailRows () {
 var map = {};
 var order = [];
 for (var i = 0; i < arguments.length; i++) {
 (arguments[i] || []).forEach(function (d) {
 if (!d || !d.label) return;
 if (!map.hasOwnProperty(d.label)) order.push(d.label);
 map[d.label] = d;
 });
 }
 return order.map(function (lbl) { return map[lbl]; });
 }

 function pageLevelWindowDetails (meta, calc, productName) {
 meta = meta || readProductMeta();
 calc = calc || getCalcContainer();
 productName = productName || productNameFromCalc(calc, meta);
 var rows = [{ label: 'Product', value: productName }];
 [
 ['calc-track', 'Track'],
 ['calc-color', 'Profile colour'],
 ['calc-profile', 'Profile / system'],
 ['calc-system', 'System'],
 ['calc-hardware', 'Hardware']
 ].forEach(function (p) {
 var d = calcSelectDetail(p[0], p[1]);
 if (d) rows.push(d);
 });
 var mesh = calcCheckboxDetail('calc-mesh', 'Mesh');
 if (mesh) rows.push(mesh);
 var grillOpt = calcCheckboxDetail('calc-grill', 'Window grill option');
 if (grillOpt) rows.push(grillOpt);
 return rows;
 }

 function rowOptionDetails (rowId, meta, calc, productName) {
 meta = meta || readProductMeta();
 calc = calc || getCalcContainer();
 productName = productName || productNameFromCalc(calc, meta);
 var glassSel = document.getElementById('calc-glass');
 var coatSel = document.getElementById('calc-coating');
 var lockSel = document.getElementById('calc-lock');
 function optText (sel, val) {
 if (!sel || !sel.options) return val;
 for (var i = 0; i < sel.options.length; i++) {
 if (sel.options[i].value === val) return cleanLabel(sel.options[i].textContent);
 }
 return val;
 }
 var rowOpts = [];
 if (window.rowSelections && typeof window.rowSelections.get === 'function') {
 var rs = window.rowSelections.get(rowId);
 if (rs) {
 rowOpts = [
 { label: 'Glass', value: optText(glassSel, rs.glass) },
 { label: 'Coating', value: optText(coatSel, rs.coating) },
 { label: 'Lock', value: optText(lockSel, rs.lock) },
 { label: 'Mesh', value: rs.mesh ? 'Yes' : 'No' }
 ];
 }
 }
 if (!rowOpts.length) {
 rowOpts = [
 calcSelectDetail('calc-glass', 'Glass'),
 calcSelectDetail('calc-coating', 'Coating'),
 calcSelectDetail('calc-lock', 'Lock')
 ].filter(Boolean);
 var mesh = calcCheckboxDetail('calc-mesh', 'Mesh');
 if (mesh) rowOpts.push(mesh);
 }
 return mergeDetailRows(pageLevelWindowDetails(meta, calc, productName), rowOpts);
 }

 function leadCcEmail (lead) {
 var e = (lead && lead.email) ? String(lead.email).trim() : '';
 return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(e) ? e : '';
 }

 function readRowSnapshot (row, index, meta) {
 var amtEl = row.querySelector('.row-amount-text');
 var exact = readExactInr(amtEl);
 var calc = getCalcContainer();


 var wEl = row.querySelector('.calc-size-width');
 var hEl = row.querySelector('.calc-size-height');
 var qEl = row.querySelector('.calc-size-qty');
 var w = wEl ? (wEl.value || '').trim() : '';
 var h = hEl ? (hEl.value || '').trim() : '';
 var q = qEl ? (qEl.value || '1').trim() : '1';
 if (!w || !h) return null;

 var unitSel = document.getElementById('calc-unit');
 var unitLabel = unitSel && unitSel.options
 ? cleanLabel(unitSel.options[unitSel.selectedIndex].textContent)
 : 'ft';

 var scale = ({ft:304.8, feet:304.8, in:25.4, inches:25.4, inch:25.4, mm:1, cm:10, m:1000})[unitSel?.value || 'ft'];
 var fold = calc && scale && window.WoodenMaxAluminiumFold?.getEstimate?.(calc,{widthMm:Number(w)*scale,heightMm:Number(h)*scale});
 if (!exact && !fold) return null;

 var areaLine = '';
 var areaEl = row.querySelector('.row-area-text');
 if (areaEl && areaEl.textContent) {
 areaLine = cleanLabel(areaEl.textContent).replace(/^Area:\s*/i, '');
 }

 var productName = productNameFromCalc(calc, meta);
 var details = mergeDetailRows(
 rowOptionDetails(row.id, meta, calc, productName),
 [
 { label: 'Width × Height × Qty', value: w + ' × ' + h + ' ' + unitLabel + ' × ' + q },
 areaLine ? { label: 'Area', value: areaLine } : null
 ].filter(Boolean)
 );

 if (fold) details = mergeDetailRows(details, fold.details || []);
 var rowCount = document.querySelectorAll('.calc-size-row').length;
 if (rowCount > 1) productName = productName + ' — Opening ' + (index + 1);

 return attachCartItemIdentity({
 productKey: meta.key,
 productName: productName,
 category: meta.category || 'Products',
 details: details,
 specs: details.map(function (d) { return d.label + ': ' + d.value; }),
 area: areaLine,
 exactAmount: exact,
 amount: exact ? fmtINR(exact) : 'Price pending',
 pricePending: !!fold && !exact, foldingEstimate: fold || undefined,
 range: { min: exact, max: exact },
 pageUrl: location.href,
 ts: Date.now()
 }, meta, calc);
 }

 function readAllRowSnapshots () {
 var calc = getCalcContainer();
 if (!calc) return [];
 var meta = readProductMeta();
 meta.name = shortProductName(calc, meta);
 var rows = $$('.calc-size-row', calc);
 if (!rows.length) return [];
 var out = [];
 rows.forEach(function (row, i) {
 var snap = readRowSnapshot(row, i, meta);
 if (snap) out.push(snap);
 });
 return out;
 }

 function fmtINR (n) {
 if (!n && n !== 0) return '₹0';
 var value = Math.round(Number(n) * 100) / 100;
 if (Number.isFinite(value) && value % 1 !== 0) {
 return new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR'}).format(value);
 }
 // Indian grouping (… , 12,34,567)
 var s = String(Math.round(n));
 var lastThree = s.slice(-3);
 var rest = s.slice(0, -3);
 if (rest) lastThree = ',' + lastThree;
 rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
 return '₹' + rest + lastThree;
 }

 function uid () {
 return 'q_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
 }

 function grillInnerShapeLabel (shape) {
 var m = { rect: 'Rectangle / Square', round: 'Round', oval: 'Oval' };
 return m[shape] || shape || '—';
 }

 function grillGapTypeLabel (val) {
 var m = {
 uniform: 'Uniform gap',
 alternating2: 'Alternating 2 gaps',
 alternating3: 'Alternating 3 gaps'
 };
 return m[val] || val || '—';
 }

 function grillGapSpacingLine (r, inst) {
 var u = (r.unit || 'in').toLowerCase();
 var g1 = r.gap1;
 var g2 = r.gap2;
 var g3 = r.gap3;
 var gt = r.gapType || (inst && inst.val ? inst.val('grill-gap-type') : 'uniform');
 if (inst && typeof inst.numVal === 'function') {
 if (g1 == null) g1 = inst.numVal('grill-gap1');
 if (g2 == null) g2 = inst.numVal('grill-gap2');
 if (g3 == null) g3 = inst.numVal('grill-gap3');
 }
 var parts = [];
 if (g1 > 0) parts.push('Gap 1: ' + g1 + ' ' + u);
 if ((gt === 'alternating2' || gt === 'alternating3') && g2 > 0) {
 parts.push('Gap 2: ' + g2 + ' ' + u);
 }
 if (gt === 'alternating3' && g3 > 0) parts.push('Gap 3: ' + g3 + ' ' + u);
 return parts.join(' · ');
 }

 function buildGrillSpecDetails (r, meta, inst) {
 meta = meta || readProductMeta();
 var qty = r.qty || 1;
 var colorName = r.colorName || (inst && inst.selectedColor ? inst.selectedColor.name : '');
 var coating = r.coatingDetail || r.coatingFinish || '';
 var finishSel = document.getElementById('grill-coating-finish');
 if (!coating && inst && finishSel && finishSel.options && finishSel.selectedIndex >= 0) {
 coating = cleanLabel(finishSel.options[finishSel.selectedIndex].textContent) || coating;
 }
 if (!coating && inst && inst.val) coating = inst.val('grill-coating-finish') || '';
 var innerShape = r.innerShape || (inst && inst.val ? inst.val('grill-inner-shape') : 'rect');
 var rodSize = r.rodSize != null ? r.rodSize : (inst && inst.numVal ? inst.numVal('grill-rod-size') : 0);
 var hasDiv = r.hasDividers || (inst && inst.val && inst.val('grill-dividers') === 'yes');
 var rows = [
 { label: 'Grill product', value: resolveCartProductName({ productName: meta.name, name: meta.name }) },
 { label: 'Opening size', value: r.width + ' × ' + r.height + ' ' + (r.unit || 'in') },
 { label: 'Quantity', value: String(qty) },
 {
 label: 'Outer frame',
 value: (r.outerProfile || '—') + 'mm profile · ' + (r.outerThickness || '—') + 'mm wall'
 },
 {
 label: 'Inner section',
 value: (r.innerProfile || '—') + 'mm ' + grillInnerShapeLabel(innerShape) +
 ' · ' + (r.innerThickness || '—') + 'mm wall'
 },
 {
 label: 'Pattern',
 value: (r.pattern === 'mixed' ? 'Vertical + horizontal' : r.pattern || '—') + ' · ' + grillGapTypeLabel(r.gapType)
 }
 ];
 if (r.material) rows.push({label:'Material',value:r.material});
 if (r.serviceScope) rows.push({label:'Service',value:r.serviceScope==='supply' ? 'Supply only' : 'Supply + bracket fixing in Telangana'});
 if (r.totalWeight > 0) rows.push({label:'Weight',value:r.totalWeight.toFixed(2) + ' kg each · ' + (r.totalWeight * qty).toFixed(2) + ' kg total'});
 if (r.perKgRate > 0) rows.push({label:'Rate per kg',value:fmtINR(r.perKgRate) + '/kg'});
 var gapSp = grillGapSpacingLine(r, inst);
 if (gapSp) rows.push({ label: 'Selected gaps', value: gapSp });
 function gapSeries(gaps) {
   var mult = {in:1,ft:12,mm:1/25.4,cm:1/2.54,m:39.3700787}[r.unit] || 1;
   var span = (r.gapType === 'alternating3' ? 3 : r.gapType === 'alternating2' ? 2 : 1);
   return gaps.slice(0,span).map(function(g) {return Number((g/mult).toFixed(3));}).join(' / ');
 }
 if (r.exactGaps?.length) rows.push({label:'Fitted gaps between ' + (r.pattern === 'horizontal' ? 'horizontal' : 'vertical') + ' bars',value:gapSeries(r.exactGaps) + ' ' + r.unit});
 if (r.crossClearGaps?.length) rows.push({label:'Fitted gaps between cross bars',value:Array.from(new Set(r.crossClearGaps.map(gapSeries))).join('; ') + ' ' + r.unit});
 if (r.sectionSpaces && r.sectionSpaces.length > 1) {
 rows.push({ label: 'Sections', value: r.sectionSpaces.length + ' vertical section(s)' });
 }
 if (hasDiv) {
 var divTxt = (r.pattern === 'horizontal' ? 'Vertical' : 'Horizontal') + ' dividers';
 if (r.dividerCount || (inst && inst.numVal)) {
 var dc = r.dividerCount || inst.numVal('grill-divider-count');
 var dl = r.dividerLayout || inst?.val('grill-divider-layout');
 if (dc > 0) {
 divTxt += ' (' + dc + ' · ' + (dl === 'center' ? 'center grouped' : 'equal spacing') + ')';
 }
 }
 rows.push({ label: 'Dividers', value: divTxt });
 }
 rows.push({
 label: 'Coating finish',
 value: coating + (colorName ? ' — ' + colorName : '')
 });
 rows.push({
 label: 'Threaded rod (iron)',
 value: rodSize > 0 ? rodSize + 'mm rod' : 'None'
 });
 return rows;
 }

 function grillCartFieldsFromItem (it) {
 var f = Object.assign({}, it);
 f.qty = grillCartQty(it);
 (it.details || []).forEach(function (d) {
 if (d.label === 'Opening size' || d.label === 'Size') {
 var m = String(d.value).match(/([\d.]+)\s*[×x]\s*([\d.]+)\s*([a-z]+)/i);
 if (m) {
 f.width = parseFloat(m[1]);
 f.height = parseFloat(m[2]);
 f.unit = m[3];
 }
 }
 });
 return f;
 }

 /** Same size + profile + pattern on grill pages → one cart/print line */
 function grillCartFingerprint (it) {
 if (!it || !isGrillCartItem(it)) return null;
 if (it.grillSnapshot) {
 var r = it.grillSnapshot;
 var inputs = [Number(r.wInches.toFixed(4)), Number(r.hInches.toFixed(4)),
  r.outerProfile,r.outerThickness,r.innerProfile,r.innerShape,r.innerThickness,r.pattern,r.gapType,
  r.gap1,r.gapType === 'uniform' ? null : r.gap2,r.gapType === 'alternating3' ? r.gap3 : null,
  r.unit,r.coatingFinish,r.colorName,r.material,r.rodSize,r.dividerCount,r.dividerLayout,r.serviceScope];
 return JSON.stringify([it.key || '',inputs]);
 }
 var labels = ['Opening size','Size','Outer frame','Inner section','Inner pipes','Pattern','Gap spacing','Dividers','Coating finish','Coating','Threaded rod (iron)'];
 return JSON.stringify([it.key || '',(it.details || []).filter(function(d){return labels.indexOf(d.label) >= 0;})]);
 }

 function grillCartQty (it) {
 var q = 1;
 (it.details || []).forEach(function (d) {
 if (d.label === 'Quantity') q = parseInt(d.value, 10) || 1;
 });
 return q;
 }

 /** Parse "48 × 48 in" → sq.ft (same formula as grills calculator). */
 function parseGrillSizeSqFt (sizeStr) {
 var s = String(sizeStr || '').trim();
 var m = s.match(/([\d.]+)\s*[×x]\s*([\d.]+)\s*(in(?:ch(?:es)?)?|ft(?:ee?t)?|mm|cm)?/i);
 if (!m) return 0;
 var w = parseFloat(m[1]);
 var h = parseFloat(m[2]);
 var u = (m[3] || 'in').toLowerCase();
 var wIn;
 var hIn;
 if (/^ft/.test(u)) {
 wIn = w * 12;
 hIn = h * 12;
 } else if (u === 'mm') {
 wIn = w / 25.4;
 hIn = h / 25.4;
 } else if (u === 'cm') {
 wIn = w / 2.54;
 hIn = h / 2.54;
 } else {
 wIn = w;
 hIn = h;
 }
 if (!(wIn > 0 && hIn > 0)) return 0;
 return (wIn * hIn) / 144;
 }

 function grillAreaSummaryLine (perArea, qty) {
 perArea = Number(perArea) || 0;
 qty = parseInt(qty, 10) || 1;
 if (!(perArea > 0)) return '';
 var total = perArea * qty;
 return perArea.toFixed(2) + ' sq.ft × ' + qty + ' = ' + total.toFixed(2) + ' sq.ft';
 }

 function resolveGrillPerAreaSqFt (it) {
 if (!it) return 0;
 if (it.grillPerAreaSqFt > 0) return it.grillPerAreaSqFt;
 var per = 0;
 (it.details || []).forEach(function (d) {
 if (d.label === 'Area (per grill)') {
 per = parseFloat(String(d.value).replace(/[^\d.]/g, '')) || per;
 } else if (d.label === 'Area' && /sq\.?\s*ft/i.test(d.value)) {
 var am = String(d.value).match(/([\d.]+)\s*sq/i);
 if (am) per = parseFloat(am[1]) || per;
 } else if (d.label === 'Size') {
 per = per || parseGrillSizeSqFt(d.value);
 }
 });
 if (per > 0) return per;
 if (it.wInches > 0 && it.hInches > 0) return (it.wInches * it.hInches) / 144;
 if (it.width > 0 && it.height > 0) {
 return parseGrillSizeSqFt(it.width + ' × ' + it.height + ' ' + (it.unit || 'in'));
 }
 var calc = document.querySelector('[data-grill-calculator]');
 if (calc && calc._wmGrillsCalc && calc._wmGrillsCalc.lastResults) {
 var r = calc._wmGrillsCalc.lastResults;
 if (r.totalAreaSqFt > 0) return r.totalAreaSqFt;
 }
 return 0;
 }

 function enrichGrillCartItem (it) {
 if (!it || resolveCartCategory(it) !== 'Safety Grills') return finalizeCartItemForPrint(it);
 var copy = Object.assign({}, it);
 var meta = { name: copy.productName || copy.name || 'Safety Grills' };
 var inst = null;
 var calc = document.querySelector('[data-grill-calculator]');
 if (calc && calc._wmGrillsCalc) inst = calc._wmGrillsCalc;
 var fields = grillCartFieldsFromItem(copy);
 var baseDetails = buildGrillSpecDetails(fields, meta, copy.grillSnapshot ? null : inst);
 var qty = grillCartQty(copy);
 var perA = resolveGrillPerAreaSqFt(copy);
 if (perA > 0) {
 copy.grillPerAreaSqFt = perA;
 copy.grillTotalAreaSqFt = perA * qty;
 copy.area = grillAreaSummaryLine(perA, qty);
 copy.details = injectGrillAreaIntoDetails(baseDetails, perA, qty, copy.grillPerSqftRate || 0);
 } else {
 copy.details = baseDetails;
 }
 copy.specs = (copy.details || []).map(function (d) { return d.label + ': ' + d.value; });
 return finalizeCartItemForPrint(copy);
 }

 function buildPergolaCalcDetails (est) {
 if (!est) return [];
 var rows = [
 { label: 'Footprint', value: est.width + ' × ' + est.depth + ' ft (' + est.area + ' sq.ft)' },
 { label: 'Structure', value: est.materialDetail || est.material || '—' },
 { label: 'Fitting', value: est.fittingMode || '—' },
 { label: 'Powder coating', value: est.coatingKey || '—' },
 { label: 'Roof product', value: est.roofProduct || '—' },
 { label: 'Structure cost', value: fmtINR(est.baseTotal || 0) },
 { label: 'Roof cost', value: fmtINR(est.glazingTotal || 0) },
 { label: 'Coating cost', value: fmtINR(est.coatingTotal || 0) }
 ];
 if (est.pillarCount) {
 rows.push({
 label: 'Pillars',
 value: (est.pillarLabel || '') + ' × ' + est.pillarCount + ' — ' + fmtINR(est.pillarTotal || 0)
 });
 }
 if (est.motorTotal) {
 rows.push({ label: 'Motors', value: (est.motorLabel || '') + ' — ' + fmtINR(est.motorTotal) });
 }
 if (est.totalFrameRft > 0) {
 rows.push({ label: 'Frame length', value: est.totalFrameRft + ' rft' });
 }
 if (est.glazingSheets > 0) {
 rows.push({
 label: 'Roof sheets',
 value: est.glazingSheets + ' sheet(s)' +
 (est.sheetW && est.sheetH ? ' · ' + est.sheetW + '×' + est.sheetH + ' ft' : '')
 });
 }
 rows.push({ label: 'Line total', value: fmtINR(est.estimatedTotal || 0) });
 return rows;
 }

 function buildPergolaMetaPayload (est) {
 if (!est) return null;
 return {
 pageTitle: est.pageTitle,
 pageUrl: est.pageUrl,
 pergolaLineId: est.pergolaLineId,
 pergolaLineLabel: est.pergolaLineLabel,
 width: est.width,
 depth: est.depth,
 area: est.area,
 material: est.material,
 materialDetail: est.materialDetail,
 fittingMode: est.fittingMode,
 coatingKey: est.coatingKey,
 roofProduct: est.roofProduct,
 baseTotal: est.baseTotal,
 glazingTotal: est.glazingTotal,
 coatingTotal: est.coatingTotal,
 pillarCount: est.pillarCount,
 pillarLabel: est.pillarLabel,
 pillarTotal: est.pillarTotal,
 motorLabel: est.motorLabel,
 motorTotal: est.motorTotal,
 estimatedTotal: est.estimatedTotal,
 totalFrameRft: est.totalFrameRft,
 glazingSheets: est.glazingSheets,
 sheetW: est.sheetW,
 sheetH: est.sheetH
 };
 }

 function enrichPergolaCartItem (it) {
 if (!it || resolveCartCategory(it) !== 'Pergolas') return finalizeCartItemForPrint(it);
 var live = window.__pergolaLastEstimate;
 if (live && canBackfillFromLiveCalc(it)) {
 return patchPrintItem(it, {
 productName: live.pergolaLineLabel || it.productName,
 details: buildPergolaCalcDetails(live),
 area: live.width + ' × ' + live.depth + ' ft (' + live.area + ' sq.ft)',
 exactAmount: live.estimatedTotal || it.exactAmount,
 amount: fmtINR(live.estimatedTotal || itemExactAmount(it)),
 pergolaMeta: buildPergolaMetaPayload(live)
 });
 }
 if (it.pergolaMeta) {
 return patchPrintItem(it, {
 productName: it.pergolaMeta.pergolaLineLabel || it.productName,
 details: buildPergolaCalcDetails(it.pergolaMeta),
 area: it.pergolaMeta.width + ' × ' + it.pergolaMeta.depth + ' ft (' + it.pergolaMeta.area + ' sq.ft)',
 exactAmount: it.pergolaMeta.estimatedTotal || it.exactAmount,
 amount: fmtINR(it.pergolaMeta.estimatedTotal || itemExactAmount(it))
 });
 }
 return finalizeCartItemForPrint(it);
 }

 function enrichMirrorCartItem (it) {
 if (!it || !isMirrorCartItem(it)) return it;
 var catalog = $('#wmCatalogCalc');
 var live = catalog && catalog._lastCalc;
 if (live && canBackfillFromLiveCalc(it) && (!it.productKey || it.productKey === live.slug)) {
 return patchPrintItem(it, {
 productName: live.pageTitle || it.productName,
 details: buildMirrorCalcDetails(live),
 area: live.dims
 ? live.dims.w + ' × ' + live.dims.h + ' ft (' + live.dims.sqft.toFixed(2) + ' sq.ft)'
 : it.area,
 exactAmount: live.orderTotal || live.perPiece || it.exactAmount,
 amount: fmtINR(live.orderTotal || live.perPiece || itemExactAmount(it)),
 mirrorMeta: buildMirrorMetaPayload(live)
 });
 }
 var rebuilt = mirrorCalcSnapshotFromMeta(it.mirrorMeta);
 if (rebuilt) {
 return patchPrintItem(it, {
 productName: rebuilt.pageTitle || it.productName,
 details: buildMirrorCalcDetails(rebuilt),
 area: rebuilt.dims
 ? rebuilt.dims.w + ' × ' + rebuilt.dims.h + ' ft (' + rebuilt.dims.sqft.toFixed(2) + ' sq.ft)'
 : it.area,
 exactAmount: rebuilt.orderTotal || it.exactAmount,
 amount: fmtINR(rebuilt.orderTotal || itemExactAmount(it))
 });
 }
 return finalizeCartItemForPrint(it);
 }

 function enrichWindowCartItem (it) {
 var cat = resolveCartCategory(it);
 if (!it || cat === 'Safety Grills' || cat === 'Glass Railing' ||
 cat === 'Mirror Profiles' || cat === 'Pergolas' || isMirrorCartItem(it)) {
 return finalizeCartItemForPrint(it);
 }
 if (it.calcSnapshot && it.calcSnapshot.details && it.calcSnapshot.details.length) {
 var snapName = it.calcSnapshot.productName || it.productName;
 var snapDetails = it.calcSnapshot.details.filter(function (d) {
 return d && d.label !== 'Product' && d.label !== 'Category';
 });
 if (canRebuildFromLiveCalc(it) && isShowerCalcDom()) {
 var liveShower = buildShowerCalcDetails(getCalcContainer(), itemExactAmount(it));
 if (liveShower.length) snapDetails = liveShower;
 }
 return patchPrintItem(it, {
 productName: snapName,
 category: cat,
 details: mergeDetailRows(
 [{ label: 'Product', value: snapName }, { label: 'Category', value: cat }],
 snapDetails
 )
 });
 }
 if (canBackfillFromLiveCalc(it)) {
 var liveCalc = getCalcContainer();
 if (liveCalc && liveCalc.id !== 'wmCatalogCalc' && liveCalc.id !== 'product-pricing-root' &&
 liveCalc.getAttribute('data-grill-calculator') == null) {
 var liveMeta = readProductMeta();
 var liveExact = itemExactAmount(it);
 var liveName = productNameFromCalc(liveCalc, liveMeta);
 var liveStd = isShowerCalcDom()
 ? buildShowerCalcDetails(liveCalc, liveExact)
 : buildStandardWindowCalcDetails(liveCalc, liveExact);
 if (liveStd.length) {
 return patchPrintItem(it, {
 productName: liveName,
 category: cat,
 details: mergeDetailRows(
 [{ label: 'Product', value: liveName }, { label: 'Category', value: cat }],
 liveStd
 )
 });
 }
 }
 }
 if ((hasSubstantiveCartDetails(it) && !it._virtual) || !canBackfillFromLiveCalc(it)) {
 return finalizeCartItemForPrint(it);
 }
 var calc = getCalcContainer();
 if (!calc || calc.getAttribute('data-grill-calculator') != null ||
 calc.id === 'wmCatalogCalc' || calc.id === 'product-pricing-root') {
 return finalizeCartItemForPrint(it);
 }
 var meta = readProductMeta();
 var exact = itemExactAmount(it);
 var pname = productNameFromCalc(calc, meta);
 var std = isShowerCalcDom() ? buildShowerCalcDetails(calc, exact) : buildStandardWindowCalcDetails(calc, exact);
 return patchPrintItem(it, {
 productName: pname,
 category: cat,
 details: mergeDetailRows(
 [{ label: 'Product', value: pname }, { label: 'Category', value: cat }],
 std,
 it.details || []
 )
 });
 }

 function enrichGlassRailingCartItem (it) {
 if (!it || it.category !== 'Glass Railing') return finalizeCartItemForPrint(it);
 if (hasSubstantiveCartDetails(it) && !canBackfillFromLiveCalc(it)) {
 return finalizeCartItemForPrint(it);
 }
 var live = readGlassRailingQuoteSnapshot();
 if (live && canBackfillFromLiveCalc(it)) {
 return patchPrintItem(it, {
 productName: live.productName || it.productName,
 details: live.details,
 area: live.area,
 railingRft: live.railingRft,
 exactAmount: live.exactAmount,
 amount: live.amount
 });
 }
 return finalizeCartItemForPrint(it);
 }

 function cartItemQtyLabel (it) {
 if (Number.isInteger(it?.telescopicEstimate?.quantity) && it.telescopicEstimate.quantity > 0) return String(it.telescopicEstimate.quantity);
 if (it && it.weosWindow && Number(it.qty) > 0) return String(it.qty);
 if (it && isMirrorCartItem(it)) {
 if (it.mirrorMeta && it.mirrorMeta.qty > 0) return String(it.mirrorMeta.qty);
 if (it.details) {
 for (var mi = 0; mi < it.details.length; mi++) {
 if (it.details[mi].label === 'Quantity') {
 var qm = String(it.details[mi].value).match(/(\d+)/);
 if (qm) return qm[1];
 }
 }
 }
 return '1';
 }
 if (it && isGrillCartItem(it)) return String(grillCartQty(it));
 if (it && it.category === 'Glass Railing') {
 if (it.railingRft > 0) return it.railingRft.toFixed(2) + ' rft';
 var m = String(it.area || '').match(/([\d.]+)\s*rft/i);
 if (m) return m[1] + ' rft';
 }
 if (it && it.details) {
 for (var i = 0; i < it.details.length; i++) {
 if (it.details[i].label === 'Quantity') return it.details[i].value;
 }
 }
 return '1';
 }

 function enrichCartItemForPrint (it) {
 if (!it) return it;
 var cat = resolveCartCategory(it);
 var routed = Object.assign({}, it, { category: cat });
 if (cat === 'Safety Grills') return enrichGrillCartItem(routed);
 if (cat === 'Glass Railing') return enrichGlassRailingCartItem(routed);
 if (cat === 'Mirror Profiles' || isMirrorCartItem(routed)) return enrichMirrorCartItem(routed);
 if (cat === 'Pergolas') return enrichPergolaCartItem(routed);
 return enrichWindowCartItem(routed);
 }

 function grillAreaDetailRows (perArea, qty, perSqftRate) {
 perArea = Number(perArea) || 0;
 qty = qty || 1;
 var rows = [];
 if (perArea > 0) {
 rows.push({ label: 'Area', value: grillAreaSummaryLine(perArea, qty) });
 }
 if (perSqftRate > 0) rows.push({ label: 'Rate', value: fmtINR(perSqftRate) + '/sqft' });
 return rows;
 }

 function injectGrillAreaIntoDetails (details, perArea, qty, perSqftRate) {
 var filtered = (details || []).filter(function (d) {
 return d.label !== 'Area' && d.label !== 'Area (per grill)' &&
 d.label !== 'Total area' && d.label !== 'Rate';
 });
 var out = [];
 var inserted = false;
 filtered.forEach(function (d) {
 out.push(d);
 if (!inserted && d.label === 'Quantity') {
 grillAreaDetailRows(perArea, qty, perSqftRate).forEach(function (a) { out.push(a); });
 inserted = true;
 }
 });
 if (!inserted) {
 grillAreaDetailRows(perArea, qty, perSqftRate).forEach(function (a) { out.push(a); });
 }
 return out;
 }

 function grillSizeLine (width, height, unit, qty) {
 return width + ' \u00D7 ' + height + ' ' + unit + ' \u00B7 Qty ' + qty;
 }

 function mergeGrillCartLine (existing, incoming) {
 var qty = grillCartQty(existing) + grillCartQty(incoming);
 var merged = Object.assign({}, existing);
 merged.id = existing.id;
 merged.exactAmount = (existing.exactAmount || 0) + (incoming.exactAmount || 0);
 merged.amount = isExplicitPricePending(merged) ? 'Quote required' : fmtINR(merged.exactAmount);
 merged.qty = qty;
 var perArea = existing.grillPerAreaSqFt || incoming.grillPerAreaSqFt || 0;
 var perSqft = existing.grillPerSqftRate || incoming.grillPerSqftRate || 0;
 merged.grillPerAreaSqFt = perArea;
 merged.grillPerSqftRate = perSqft;
 merged.grillTotalAreaSqFt = perArea * qty;
 var sizeVal = '';
 merged.details = (existing.details || []).map(function (d) {
 if (d.label === 'Quantity') return { label: 'Quantity', value: String(qty) };
 if (d.label === 'Weight' && existing.totalWeight > 0) return {label:'Weight',value:existing.totalWeight.toFixed(2) + ' kg each · ' + (existing.totalWeight * qty).toFixed(2) + ' kg total'};
 if (d.label === 'Size') sizeVal = d.value;
 return d;
 });
 if (!(perArea > 0)) perArea = resolveGrillPerAreaSqFt(merged) || resolveGrillPerAreaSqFt(incoming);
 merged.grillPerAreaSqFt = perArea;
 merged.grillTotalAreaSqFt = perArea * qty;
 merged.details = injectGrillAreaIntoDetails(merged.details, perArea, qty, perSqft);
 merged.area = grillAreaSummaryLine(perArea, qty) || (sizeVal ? sizeVal + ' \u00B7 Qty ' + qty : merged.area);
 merged.specs = (merged.details || []).map(function (d) { return d.label + ': ' + d.value; });
 return merged;
 }

 /**
 * Identical grill lines (same size, profile, pattern, finish) merge into one
 * row with a higher quantity. The merge is an update on the existing item, so
 * the row keeps its itemId instead of being deleted and recreated.
 */
 function addGrillSnapToStore (snap) {
 var s = store();
 if (!s) return null;
 var enriched = enrichGrillCartItem(snap);
 var fp = grillCartFingerprint(enriched);
 if (!fp) return s.add(enriched);
 var snapPath = cartItemPagePath(enriched);
 var result = s.upsert(
 enriched,
 function (existing) {
 // Same page only — an identical grill saved on a different product page
 // is a separate line item, not a quantity bump.
 return grillCartFingerprint(existing) === fp && cartItemPagePath(existing) === snapPath;
 },
 function (existing, incoming) { return mergeGrillCartLine(existing, incoming); }
 );
 if (result) scheduleEstimatePulse();
 return result;
 }

 function collapseGrillCartLines (cart) {
 var merged = {};
 var order = [];
 cart.forEach(function (it) {
 var fp = grillCartFingerprint(it);
 if (!fp) {
 order.push({ k: 'o', item: it });
 return;
 }
 if (!merged[fp]) {
 merged[fp] = Object.assign({}, it);
 order.push({ k: 'g', fp: fp });
 } else {
 merged[fp] = mergeGrillCartLine(merged[fp], it);
 }
 });
 return order.map(function (e) {
 return enrichGrillCartItem(e.k === 'g' ? merged[e.fp] : e.item);
 });
 }

 function cartSnapFromGrillQuotationItem (it, meta) {
 meta = meta || readProductMeta();
 var colorSuffix = it.colorName ? ' \u2014 ' + it.colorName : '';
 var qty = it.qty || 1;
 var perArea = it.totalAreaSqFt || 0;
 if (!(perArea > 0) && it.wInches > 0 && it.hInches > 0) {
 perArea = (it.wInches * it.hInches) / 144;
 }
 if (!(perArea > 0)) {
 perArea = parseGrillSizeSqFt(it.width + ' \u00D7 ' + it.height + ' ' + (it.unit || 'in'));
 }
 var specSource = Object.assign({}, it, { colorName: it.colorName || (colorSuffix ? colorSuffix.replace(/^ \u2014 /, '') : '') });
 var details = injectGrillAreaIntoDetails(
 buildGrillSpecDetails(specSource, meta, null),
 perArea,
 qty,
 it.perSqftRate || 0
 );
 return attachCartItemIdentity({
 key: (location.pathname || 'grill').replace(/[^\w-]+/g, '-'),
 productName: productNameFromCalc(null, meta),
 name: productNameFromCalc(null, meta),
 category: 'Safety Grills',
 grillDrawing: safeGrillDrawing(it.grillDrawing),
 amount: it.pricePending ? 'Quote required' : fmtINR(it.grandTotal),
 exactAmount: it.pricePending ? 0 : Math.round(it.grandTotal * 100) / 100,
 pricePending: it.pricePending === true,
 grillSnapshot: Object.assign({},it,{grillDrawing:undefined}),
 material:it.material, totalWeight:it.totalWeight, perKgRate:it.perKgRate, serviceScope:it.serviceScope,
 gap1:it.gap1, gap2:it.gap2, gap3:it.gap3,
 exactGaps:it.exactGaps, crossClearGaps:it.crossClearGaps,
 dividerCount:it.dividerCount, dividerLayout:it.dividerLayout,
 grillPerAreaSqFt: perArea,
 grillPerSqftRate: it.perSqftRate || 0,
 grillTotalAreaSqFt: perArea * qty,
 wInches: it.wInches,
 hInches: it.hInches,
 width: it.width,
 height: it.height,
 unit: it.unit,
 outerProfile: it.outerProfile,
 outerThickness: it.outerThickness,
 innerProfile: it.innerProfile,
 innerShape: it.innerShape,
 innerThickness: it.innerThickness,
 pattern: it.pattern,
 gapType: it.gapType,
 coatingFinish: it.coatingDetail || it.coatingFinish,
 coatingDetail:it.coatingDetail,
 colorName: it.colorName,
 rodSize: it.rodSize,
 hasDividers: it.hasDividers,
 sectionSpaces: it.sectionSpaces,
 qty: qty,
 area: grillAreaSummaryLine(perArea, qty) || grillSizeLine(it.width, it.height, it.unit, qty),
 details: details,
 specs: details.map(function (d) { return d.label + ': ' + d.value; }),
 pageUrl: typeof location !== 'undefined' ? location.href : '',
 ts: Date.now()
 }, meta, null);
 }

 // Apply only the just-added design, never replay or remove existing saved rows.
 function addGrillConfiguration(it) {
 var s = store();
 if (!s) return null;
 var snap = cartSnapFromGrillQuotationItem(it);
 var editing = pendingEditTarget();
 if (editing && isGrillCartItem(editing)) {
   var item = s.update(editing.itemId, snap);
   s.clearEditing();
   syncCartBadges();
   return item;
 }
 var saved = addGrillSnapToStore(snap);
 syncCartBadges();
 return saved;
 }

 function removeGrillConfiguration(it) {
 var s = store();
 if (!s) return;
 var snap = cartSnapFromGrillQuotationItem(it);
 var fp = grillCartFingerprint(snap);
 var row = s.list().find(function(x) {return cartItemPagePath(x) === livePagePath() && grillCartFingerprint(x) === fp;});
 if (!row) return;
 var qty = grillCartQty(row) - grillCartQty(snap);
 if (qty <= 0) s.remove(row.itemId);
 else {
  var exact = Math.max(0, row.exactAmount - snap.exactAmount);
  var updated = Object.assign({},row,{qty:qty,exactAmount:exact,amount:row.pricePending ? 'Quote required' : fmtINR(exact)});
  updated.details = (row.details || []).map(function(d){return d.label === 'Quantity' ? {label:'Quantity',value:String(qty)} : d;});
  s.update(row.itemId,enrichGrillCartItem(updated));
 }
 syncCartBadges();
 }

 // ---------- Storage ----------
 /**
 * All quote state lives in js/quote-store.js. Every read hands back a fresh
 * deep clone and every write deep-clones on the way in, so one calculator can
 * no longer reach into another saved item's nested config.
 */
 function store () {
 return window.WoodenMaxQuoteStore || null;
 }

 function readCart () {
 var s = store();
 return s ? s.list() : [];
 }

 function writeCart (items) {
 var s = store();
 if (!s) return;
 s.replaceAll(items || []);
 syncCartBadges();
 }

 function syncCartBadges () {
 var cart = readCart();
 var n = cart.length;
 var grand = cartGrandTotal(cart).exact;
 var globalBtn = document.getElementById('wmGlobalQuoteCart');
 if (globalBtn) {
 var cnt = globalBtn.querySelector('.wm-global-quote-cart-count');
 if (cnt) cnt.textContent = String(n);
 var totalEl = document.getElementById('wmQuoteCartTotal');
 if (totalEl) {
 if (n > 0) {
 totalEl.textContent = !grand && cart.some(isExplicitPricePending) ? 'Price pending' : !grand && hasTelescopicEstimate(cart) ? 'By quote' : fmtINR(grand);
 totalEl.hidden = false;
 } else {
 totalEl.textContent = '';
 totalEl.hidden = true;
 }
 }
 var hideOnMobileCalc = document.body.classList.contains(BODY_FLAG) &&
 window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
 globalBtn.hidden = hideOnMobileCalc;
 globalBtn.classList.toggle('has-items', n > 0);
 }
 var bar = document.getElementById('calcStickyBar');
 if (bar) updateStickyViewEstimate(bar, readPrice() || '');
 }
 function readLead () {
 var s = store();
 return s ? s.getCustomer() : null;
 }
 function writeLead (data) {
 var s = store();
 if (s) s.setCustomer(data);
 }

 // ---------- Calculator context ----------
 function getCalcKind () {
 if ($('#product-pricing-root')) return 'pergola';
 if ($('#wmCatalogCalc')) return 'catalog';
 if ($('.price-calculator-container')) return 'window';
 return null;
 }

 function getCalcContainer () {
 return (
 $('.price-calculator-container') ||
 $('#product-pricing-root') ||
 $('#wmCatalogCalc')
 );
 }

 function isGrillCalcPage () {
 return !!document.querySelector('[data-grill-calculator]') ||
 /\/products\/grills\//i.test(location.pathname || '');
 }

 function configureGrillStickyBar (bar) {
 if (!bar || !isGrillCalcPage()) return;
 var exact = bar.querySelector('.calc-sticky-exact');
 if (exact) exact.remove();
 var add = bar.querySelector('[data-action="add-to-cart-sticky"]');
 if (add) {
 add.classList.add('calc-sticky-add--cart');
 var span = add.querySelector('span');
 if (span) span.textContent = UI.saveSticky;
 }
 }

 function migrateStickyBarLayout (bar) {
 if (!bar) return;
 var exact = bar.querySelector('.calc-sticky-exact');
 if (exact) exact.remove();
 if (bar.querySelector('[data-action="open-estimate"]')) return;
 var info = bar.querySelector('.calc-sticky-info');
 if (!info) return;
 var priceEl = info.querySelector('.calc-sticky-price');
 var btn = document.createElement('button');
 btn.type = 'button';
 btn.className = 'calc-sticky-view-estimate';
 btn.setAttribute('data-action', 'open-estimate');
 btn.setAttribute('title', 'Open your saved project estimate');
 btn.innerHTML =
 '<span class="calc-sticky-view-stack">' +
 '<span class="calc-sticky-view-label">' + UI.viewEstimate + '</span>' +
 '<span class="calc-sticky-view-meta calc-sticky-price is-placeholder">' +
 escapeHtml(priceEl ? priceEl.textContent : 'Enter sizes to see price') +
 '</span>' +
 '</span>';
 info.replaceWith(btn);
 var addSpan = bar.querySelector('[data-action="add-to-cart-sticky"] span');
 if (addSpan) addSpan.textContent = UI.saveSticky;
 }

 function updateStickyViewEstimate (bar, livePriceText) {
 if (!bar) return;
 var viewBtn = bar.querySelector('[data-action="open-estimate"]');
 if (!viewBtn) return;
 var labelEl = viewBtn.querySelector('.calc-sticky-view-label');
 var metaEl = viewBtn.querySelector('.calc-sticky-view-meta');
 if (labelEl) labelEl.textContent = UI.viewEstimate;
 if (!metaEl) return;
 var cart = readCart();
 var n = cart.length;
 var grand = cartGrandTotal(cart).exact;
 if (n > 0) {
 metaEl.textContent = (!grand && hasTelescopicEstimate(cart) ? 'By quote' : fmtINR(grand)) + ' · ' + n + ' saved';
 metaEl.classList.remove('is-placeholder');
 } else if (livePriceText) {
 metaEl.textContent = livePriceText + ' · this page';
 metaEl.classList.remove('is-placeholder');
 } else {
 metaEl.textContent = 'Nothing saved yet';
 metaEl.classList.add('is-placeholder');
 }
 }

 function bindStickyViewEstimate (bar) {
 if (!bar) return;
 migrateStickyBarLayout(bar);
 var viewBtn = bar.querySelector('[data-action="open-estimate"]');
 if (!viewBtn || viewBtn._wmViewBound) return;
 viewBtn._wmViewBound = true;
 viewBtn.addEventListener('click', function () {
 openSheet();
 });
 }

 function cleanLabel (txt) {
 return String(txt || '')
 .replace(/<[^>]+>/g, '')
 .replace(/\s+/g, ' ')
 .trim()
 .replace(/:$/, '');
 }

 function isGlassRailingPage () {
 return /\/products\/glass-railing\//i.test(location.pathname || '') ||
 !!document.getElementById('price-calculator-glass-railing-balcony') ||
 !!document.getElementById('price-calculator-glass-railing-staircase');
 }

 function getGlassRailingCalculatorInstance () {
 var ids = ['glass-railing-balcony', 'glass-railing-staircase'];
 for (var i = 0; i < ids.length; i++) {
 var inst = window['calculator_' + ids[i]];
 if (inst && typeof inst.getQuoteSnapshot === 'function') return inst;
 }
 return null;
 }

 function readGlassRailingQuoteSnapshot () {
 if (!isGlassRailingPage()) return null;
 var inst = getGlassRailingCalculatorInstance();
 if (!inst || typeof inst.getQuoteSnapshot !== 'function') return null;
 return inst.getQuoteSnapshot();
 }

 var MIRROR_MODE_LABELS = {
 'round-touch': 'Round touch LED mirror',
 'square-touch': 'Rectangular / square touch LED mirror',
 'round-slim': 'Round slim LED mirror profile',
 'wooden-round': 'Wooden finish round LED mirror',
 'imported-motion': 'Imported profile motion sensor mirror',
 'rect-led': 'Rectangular LED backlit mirror',
 'backlit-touch': 'Backlit touch mirror (imported profile)',
 'custom-rect-led': 'Custom rectangular LED mirror',
 'half-round': 'Half-round LED mirror',
 'bevel-modular': 'Bevel modular mirror line',
 'luxury-glass': 'Luxury dual-glass mirror'
 };

 function mirrorColorLabel (id) {
 var cfg = (typeof window !== 'undefined' && window.WM_MIRROR_RATES && window.WM_MIRROR_RATES.profileColors) || {};
 var labels = cfg.labels || {
 'matt-black': 'Matt Black',
 'matt-grey': 'Matt Grey',
 'matt-gold': 'Matt Gold',
 'brush-gold': 'Brush Gold',
 'rose-gold': 'Rose Gold'
 };
 return labels[id] || id || '—';
 }

 function mirrorGlassLabel (id) {
 if (id === 'gold-plus') return 'Gold Plus';
 if (id === 'saint-gobain') return 'Saint Gobain';
 return id || '—';
 }

 function mirrorCalcSnapshotFromMeta (meta) {
 if (!meta) return null;
 if (meta.dims && meta.opts) return meta;
 if (!meta.qty && !meta.perPiece) return null;
 return {
 pageTitle: meta.pageTitle,
 slug: meta.slug,
 dims: meta.dims,
 opts: meta.opts || {},
 qty: meta.qty || 1,
 perPiece: meta.perPiece,
 orderTotal: meta.orderTotal,
 mode: meta.mode,
 ratePerSqft: meta.ratePerSqft,
 packingAmt: meta.packingAmt || 0,
 hardwareList: meta.hardwareList || []
 };
 }

 function buildMirrorCalcDetails (c) {
 if (!c) return [];
 var o = c.opts || {};
 var dims = c.dims || {};
 var sqft = dims.sqft || (dims.w > 0 && dims.h > 0 ? dims.w * dims.h : 0);
 var packAmt = c.packingAmt || (o.packing ? 500 : 0);
 var qty = c.qty || 1;
 var mode = c.mode || '';
 var rows = [];

 rows.push({
 label: 'Mirror type',
 value: c.pageTitle || MIRROR_MODE_LABELS[mode] || mode || '—'
 });
 if (dims.w > 0 && dims.h > 0) {
 rows.push({
 label: 'Size',
 value: dims.w + ' × ' + dims.h + ' ft' + (sqft > 0 ? ' (' + sqft.toFixed(2) + ' sq.ft)' : '')
 });
 }
 rows.push({ label: 'Quantity', value: String(qty) + ' piece(s)' });
 rows.push({ label: 'Profile colour', value: mirrorColorLabel(o.color) });
 rows.push({ label: 'Mirror glass', value: mirrorGlassLabel(o.glassBrand) });

 if (mode === 'bevel-modular') {
 rows.push({ label: 'Profile add-on', value: o.profile ? 'Yes' : 'No' });
 rows.push({ label: 'LED V120 add-on', value: o.ledV120 ? 'Yes' : 'No' });
 rows.push({ label: 'LED V220 add-on', value: o.ledV220 ? 'Yes' : 'No' });
 } else if (mode === 'luxury-glass') {
 rows.push({ label: 'LED strip', value: (o.led || 'v120').toUpperCase() });
 if (o.sensor === 'motion') {
 rows.push({ label: 'Sensor', value: 'Motion — ' + (o.glassCount || 2) + ' glass panel(s)' });
 } else if (o.sensor === 'touch') {
 rows.push({ label: 'Sensor', value: 'Touch sensor' });
 } else {
 rows.push({ label: 'Sensor', value: 'None' });
 }
 } else if (mode) {
 rows.push({ label: 'LED strip', value: (o.led || 'v120').toUpperCase() });
 rows.push({
 label: 'Touch sensor',
 value: o.touchAmp === '5' ? '5A upgrade' : '3A standard'
 });
 rows.push({ label: 'LED driver', value: (o.driver || '5') + 'A' });
 }

 rows.push({
 label: 'Export packing',
 value: o.packing
 ? ('Yes — ' + fmtINR(packAmt) + '/pc × ' + qty + ' = ' + fmtINR(packAmt * qty))
 : 'No'
 });

 if (c.ratePerSqft > 0) {
 rows.push({ label: 'Base rate (LED/profile)', value: fmtINR(c.ratePerSqft) + '/sq.ft' });
 }
 if (c.hardwareList && c.hardwareList.length) {
 rows.push({ label: 'Hardware bundle', value: c.hardwareList.join('; ') });
 }
 if (c.perPiece > 0) rows.push({ label: 'Per piece', value: fmtINR(c.perPiece) });
 if (c.orderTotal > 0) rows.push({ label: 'Line total', value: fmtINR(c.orderTotal) });

 return rows;
 }

 function buildMirrorMetaPayload (mc) {
 if (!mc) return null;
 return {
 pageTitle: mc.pageTitle,
 slug: mc.slug,
 dims: mc.dims,
 opts: mc.opts,
 qty: mc.qty || 1,
 perPiece: mc.perPiece,
 orderTotal: mc.orderTotal,
 mode: mc.mode,
 ratePerSqft: mc.ratePerSqft,
 packing: !!(mc.opts && mc.opts.packing),
 packingAmt: mc.packingAmt || 0,
 hardwareList: mc.hardwareList || []
 };
 }

 function buildShowerCalcDetails (calc, exact) {
 if (!calc) calc = getCalcContainer();
 var rows = [];
 var leftW = $('#calc-left-width', calc) || document.getElementById('calc-left-width');
 var rightW = $('#calc-right-width', calc) || document.getElementById('calc-right-width');
 var h = $('#calc-height', calc) || document.getElementById('calc-height');
 var unitSel = $('#calc-unit', calc) || document.getElementById('calc-unit');
 var unitLabel = unitSel && unitSel.options && unitSel.selectedIndex >= 0
 ? cleanLabel(unitSel.options[unitSel.selectedIndex].textContent)
 : 'ft';
 if (leftW && leftW.value) {
 var sizeParts = [leftW.value.trim()];
 if (rightW && rightW.value && rightW.offsetParent !== null) sizeParts.push(rightW.value.trim());
 if (h && h.value) sizeParts.push(h.value.trim());
 rows.push({ label: 'Size (W × H)', value: sizeParts.join(' × ') + ' ' + unitLabel });
 } else {
 var w = $('#calc-width', calc);
 if (w && w.value && h && h.value) {
 rows.push({ label: 'Size (W × H)', value: w.value.trim() + ' × ' + h.value.trim() + ' ' + unitLabel });
 }
 }
 var areaEl = $('#calc-area-display', calc) || document.getElementById('calc-area-display');
 if (areaEl && cleanLabel(areaEl.textContent)) {
 rows.push({ label: 'Area', value: cleanLabel(areaEl.textContent) });
 }
 var dimEl = $('#calc-dimension-display', calc) || document.getElementById('calc-dimension-display');
 if (dimEl && cleanLabel(dimEl.textContent)) {
 rows.push({ label: 'Dimensions', value: cleanLabel(dimEl.textContent) });
 }
 [
 ['calc-shower-type', 'Shower configuration'],
 ['calc-profile-finish', 'Profile finish'],
 ['calc-glass-type', 'Glass type'],
 ['calc-glass-color', 'Glass colour'],
 ['calc-door-type', 'Door type'],
 ['calc-hardware-finish', 'Hardware finish'],
 ['calc-door-count', 'Number of doors']
 ].forEach(function (p) {
 var d = calcSelectDetail(p[0], p[1]);
 if (d) rows.push(d);
 });
 var numEl = $('#calc-number', calc) || $('#calc-quantity', calc) || document.getElementById('calc-quantity');
 if (numEl && numEl.value) rows.push({ label: 'Quantity', value: String(numEl.value) });
 if (exact > 0) rows.push({ label: 'Line total', value: fmtINR(exact) });
 return rows;
 }

 function buildStandardWindowCalcDetails (calc, exact) {
 if (!calc) return [];
 if (isShowerCalcDom()) return buildShowerCalcDetails(calc, exact);
 var rows = [];
 var w = $('#calc-width', calc);
 var h = $('#calc-height', calc);
 var unitSel = $('#calc-unit', calc);
 var unitLabel = unitSel && unitSel.options && unitSel.selectedIndex >= 0
 ? cleanLabel(unitSel.options[unitSel.selectedIndex].textContent)
 : 'ft';
 if (w && w.value && h && h.value) {
 rows.push({ label: 'Size (W × H)', value: w.value.trim() + ' × ' + h.value.trim() + ' ' + unitLabel });
 }
 var areaEl = $('#calc-area-display', calc);
 if (areaEl && (areaEl.textContent || '').trim()) {
 rows.push({ label: 'Area', value: cleanLabel(areaEl.textContent) });
 }
 var numEl = $('#calc-number', calc) || $('#calc-quantity', calc);
 if (numEl && numEl.value) {
 rows.push({ label: 'Quantity', value: String(numEl.value) });
 }
 var piecesEl = $('#calc-pieces-display', calc);
 if (piecesEl && cleanLabel(piecesEl.textContent)) {
 rows.push({ label: 'Louver pieces', value: cleanLabel(piecesEl.textContent) });
 }
 var panel = calcSelectDetail('calc-panel-config', 'Door / fold set');
 if (panel) rows.push(panel);
 var glass = calcSelectDetail('calc-glass', 'Glass type');
 if (glass) rows.push(glass);
 var coat = calcSelectDetail('calc-color', 'Coating') || calcSelectDetail('calc-coating', 'Coating');
 if (coat) rows.push(coat);
 var profile = calcSelectDetail('calc-profile', 'Profile');
 if (profile) rows.push(profile);
 var track = calcSelectDetail('calc-track', 'Track');
 if (track) rows.push(track);
 var system = calcSelectDetail('calc-system', 'System');
 if (system) rows.push(system);
 var hardware = calcSelectDetail('calc-hardware', 'Hardware');
 if (hardware) rows.push(hardware);
 var lock = calcSelectDetail('calc-lock', 'Lock');
 if (lock) rows.push(lock);
 var mesh = calcCheckboxDetail('calc-mesh', 'Mesh');
 if (mesh) rows.push(mesh);
 var mainEl = $('#calc-result-main', calc);
 if (mainEl && readExactInr(mainEl) > 0) {
 rows.push({ label: 'Panel / base cost', value: fmtINR(readExactInr(mainEl)) });
 }
 var wastageEl = $('#calc-result-wastage', calc);
 if (wastageEl && readExactInr(wastageEl) > 0) {
 rows.push({ label: 'Wastage cost', value: fmtINR(readExactInr(wastageEl)) });
 }
 if (exact > 0) rows.push({ label: 'Line total', value: fmtINR(exact) });
 return rows;
 }

 function grillDrawingData (calc) {
 try {
 var svg = calc?._wmGrillsCalc?._previewWrap?.querySelector('.grill-svg-container svg') || calc?.querySelector('.grill-svg-container svg');
 if (!svg) return '';
 var value = new XMLSerializer().serializeToString(svg);
 if (value.length > 65000 || /<(?:script|foreignObject|image)\b|\bon\w+\s*=|(?:href|src)\s*=/i.test(value)) return '';
 var bytes = new TextEncoder().encode(value);
 return 'data:image/svg+xml;base64,' + btoa(Array.from(bytes, function (byte) {
   return String.fromCharCode(byte);
 }).join(''));
 } catch (_) { return ''; }
 }

 function safeGrillDrawing (value) {
 return typeof value === 'string' && value.length < 100000 &&
   /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : '';
 }

 function readGrillQuoteSnapshot () {
 var calc = document.querySelector('[data-grill-calculator]');
 var inst = calc?._wmGrillsCalc;
 var r = inst?.lastResults;
 if (!r || (!r.pricePending && !(r.grandTotal > 0)) || (inst.hasValidOrderSelection && !inst.hasValidOrderSelection())) return null;
 return cartSnapFromGrillQuotationItem(inst._snapshotItemFromR(r));
 }

 function readPriceInr () {
 var rowSnaps = readAllRowSnapshots();
 if (rowSnaps.length) {
 var sum = 0;
 rowSnaps.forEach(function (s) { sum += s.exactAmount; });
 return sum;
 }
 var grillGrand = readExactInr($('#grill-result-grand'));
 if (grillGrand) return grillGrand;
 var exact = readExactInr($('#calc-result-total'));
 if (exact) return exact;
 var catalog = $('#wmCatalogCalc');
 if (catalog && catalog._lastCalc) {
 var c = catalog._lastCalc;
 return c.orderTotal || c.perPiece || 0;
 }
 var est = window.__pergolaLastEstimate;
 if (est && est.estimatedTotal > 0) return est.estimatedTotal;
 return 0;
 }

 function trackLiveCalcIfNeeded () {
 var calc = getCalcContainer();
 if (calc && (calc.dataset.wmAnalyticsCalculationOwner || calc.classList.contains('domal-live'))) return;
 var inr = readPriceInr();
 if (!inr || inr <= 0 || inr === lastTrackedLiveInr) return;
 lastTrackedLiveInr = inr;
 if (typeof window.trackLiveEstimateCalculated !== 'function') return;
 var meta = readProductMeta();
 var areaText = readArea();
 var areaMatch = String(areaText).match(/([\d.]+)\s*sq\.?\s*ft/i);
 var areaSqft = areaMatch ? parseFloat(areaMatch[1]) : 0;
 window.trackLiveEstimateCalculated(inr, areaSqft, (meta && meta.key) || location.pathname);
 }

 function readPrice () {
 var rowSnaps = readAllRowSnapshots();
 if (rowSnaps.length) {
 var sum = 0;
 rowSnaps.forEach(function (s) { sum += s.exactAmount; });
 return fmtINR(sum);
 }
 var grillGrand = readExactInr($('#grill-result-grand'));
 if (grillGrand) return fmtINR(grillGrand);
 var el = $('#calc-result-total');
 var exact = readExactInr(el);
 if (exact) return fmtINR(exact);
 var catalog = $('#wmCatalogCalc');
 if (catalog && catalog._lastCalc) {
 var c = catalog._lastCalc;
 var tot = c.orderTotal || c.perPiece;
 if (tot > 0) return fmtINR(tot);
 }
 var est = window.__pergolaLastEstimate;
 if (est && est.estimatedTotal > 0) return fmtINR(est.estimatedTotal);
 return null;
 }

 function readArea () {
 var el = $('#calc-area-display');
 if (el) {
 var t = (el.textContent || '').trim();
 if (t) return t.replace(/^Total Area:\s*/i, '').replace(/^Glass Area\s*/i, '').trim();
 }
 var catalog = $('#wmCatalogCalc');
 if (catalog && catalog._lastCalc && catalog._lastCalc.dims) {
 var d = catalog._lastCalc.dims;
 return d.w + ' × ' + d.h + ' ft (' + d.sqft.toFixed(2) + ' sq.ft)';
 }
 var est = window.__pergolaLastEstimate;
 if (est) return est.width + ' × ' + est.depth + ' ft (' + est.area + ' sq.ft)';
 if (isGlassRailingPage()) {
 var railInst = getGlassRailingCalculatorInstance();
 if (railInst && typeof railInst.getTotalLengthFt === 'function') {
 var rft = railInst.getTotalLengthFt();
 if (rft > 0) return rft.toFixed(2) + ' rft running';
 }
 }
 return '';
 }

 function readLabeledFields (root) {
 var details = [];
 if (!root) return details;
 var seen = {};

 function push (label, value) {
 label = cleanLabel(label);
 value = cleanLabel(value);
 if (!label || !value || /^select/i.test(value)) return;
 var key = label + '::' + value;
 if (seen[key]) return;
 seen[key] = true;
 details.push({ label: label, value: value });
 }

 $$('.calc-group', root).forEach(function (group) {
 var labelEl = group.querySelector('label');
 var label = labelEl ? labelEl.textContent : '';
 var sel = group.querySelector('select');
 if (sel && sel.options && sel.selectedIndex >= 0) {
 push(label, sel.options[sel.selectedIndex].textContent);
 }
 var cb = group.querySelector('input[type="checkbox"]');
 if (cb && cb.checked) {
 var lbl = group.querySelector('label[for="' + cb.id + '"]') || labelEl;
 push(lbl ? lbl.textContent : label, 'Yes');
 }
 });

 $$('.catalog-calc-field', root).forEach(function (field) {
 var lab = field.querySelector('label');
 var label = lab ? lab.textContent : '';
 var sel = field.querySelector('select');
 var inp = field.querySelector('input[type="number"], input[type="text"], input[type="tel"], input[type="email"]');
 if (sel && sel.options) push(label, sel.options[sel.selectedIndex].textContent);
 else if (inp && inp.value) push(label, inp.value + (inp.id === 'catalogCalcQty' ? ' pc(s)' : ''));
 });

 $$('input[name="catalogCalcColor"]:checked', root).forEach(function (r) {
 var lbl = document.querySelector('label[for="' + r.id + '"]');
 push('Profile colour', lbl ? lbl.textContent : r.value);
 });

 ['#select-material', '#select-glazing', '#select-coating', '#select-fitting',
 '#select-pillar-type', '#select-motor-package', '#input-width', '#input-depth'].forEach(function (sel) {
 var el = $(sel, root) || $(sel);
 if (!el) return;
 var lab = el.closest('label');
 var label = lab ? lab.querySelector('small') : null;
 var name = label ? label.textContent : el.id.replace(/^input-|^select-/, '').replace(/-/g, ' ');
 if (el.tagName === 'SELECT' && el.options) push(name, el.options[el.selectedIndex].textContent);
 else if (el.value) push(name, el.value + (el.id.indexOf('width') >= 0 || el.id.indexOf('depth') >= 0 ? ' ft' : ''));
 });

 var pillarCnt = $('#input-pillar-count');
 if (pillarCnt && pillarCnt.value) push('Pillar qty', pillarCnt.value);

 $$('.calc-size-row', root).forEach(function (row, i) {
 var w = row.querySelector('[data-size-w], .calc-size-w, input[data-field="width"]');
 var h = row.querySelector('[data-size-h], .calc-size-h, input[data-field="height"]');
 var qty = row.querySelector('[data-size-qty], .calc-size-qty, input[data-field="qty"]');
 var parts = [];
 if (w && w.value) parts.push('W ' + w.value);
 if (h && h.value) parts.push('H ' + h.value);
 if (qty && qty.value) parts.push('Qty ' + qty.value);
 if (!parts.length) {
 var txt = (row.textContent || '').replace(/\s+/g, ' ').trim();
 if (txt.length > 4 && txt.length < 120) parts.push(txt);
 }
 if (parts.length) push('Opening #' + (i + 1), parts.join(' · '));
 });

 var dimEl = $('#calc-dimension-display');
 if (dimEl && (dimEl.textContent || '').trim()) {
 push('Dimensions', dimEl.textContent);
 }

 return details;
 }

 function readProductMeta () {
 var calc = getCalcContainer();
 var kind = getCalcKind();
 if (kind === 'catalog' && calc) {
 return {
 key: calc.getAttribute('data-page-slug') || 'mirror',
 name: calc.getAttribute('data-page-title') || (document.title || 'Mirror').split('|')[0].trim(),
 category: 'Mirror Profiles'
 };
 }
 if (kind === 'pergola' || isPergolaPage()) {
 var est = window.__pergolaLastEstimate;
 return {
 key: (est && est.pergolaLineId) || 'pergola',
 name: (est && est.pergolaLineLabel) || (document.title || 'Pergola').split('|')[0].trim(),
 category: 'Pergolas'
 };
 }
 if (!calc) return { key: 'product', name: 'Product', category: 'Products' };
 var cat = 'Aluminium Windows';
 if (calc.getAttribute('data-grill-calculator') != null || (location.pathname || '').indexOf('/grills/') >= 0) {
 cat = 'Safety Grills';
 }
 if ((location.pathname || '').indexOf('/pergola/') >= 0) cat = 'Pergolas';
 if ((location.pathname || '').indexOf('shower-partitions') >= 0) cat = 'Shower Partitions';
 if ((location.pathname || '').indexOf('metal-louvers') >= 0) cat = 'Metal Louvers';
 if ((location.pathname || '').indexOf('folding-systems') >= 0) cat = 'Folding Systems';
 if ((location.pathname || '').indexOf('telescope-windows') >= 0) cat = 'Telescopic Doors';
 if (isGlassRailingPage()) cat = 'Glass Railing';
 var calcKey = calc.getAttribute('data-product');
 if (!calcKey && isGlassRailingPage()) {
 if (document.getElementById('price-calculator-glass-railing-staircase')) calcKey = 'glass-railing-staircase';
 else if (document.getElementById('price-calculator-glass-railing-balcony')) calcKey = 'glass-railing-balcony';
 }
 var meta = {
 key: calcKey || 'product',
 name: shortProductName(calc, {
 key: calc.getAttribute('data-product') || 'product',
 name: calc.getAttribute('data-product-name') || (document.title || 'Product').split('|')[0].trim()
 }),
 category: cat
 };
 return meta;
 }

 function readQuoteSnapshot () {
 var grillSnap = readGrillQuoteSnapshot();
 if (grillSnap) return grillSnap;

 var railingSnap = readGlassRailingQuoteSnapshot();
 if (railingSnap) return railingSnap;

 var rowSnaps = readAllRowSnapshots();
 if (rowSnaps.length === 1) return rowSnaps[0];
 if (rowSnaps.length > 1) return null;

 var calc = getCalcContainer();
 var meta = readProductMeta();
 if (calc && typeof calc.telescopicEstimate === 'function') {
 var livePartition = calc.telescopicEstimate();
 if (!livePartition) return null;
 var budgetAmount = livePartition.status !== 'measured_quote' && Number.isFinite(livePartition.amount) && livePartition.amount > 0 ? livePartition.amount : null;
 var safePartition = {
 widthMm: livePartition.widthMm, heightMm: livePartition.heightMm,
 quantity: livePartition.quantity, amount: budgetAmount, details: livePartition.details,
 drawing: livePartition.drawing, selection: livePartition.selection, serviceScope: livePartition.serviceScope,
 status: budgetAmount === null ? 'measured_quote' : 'budget'
 };
 return attachCartItemIdentity({
 productKey: meta.key, productName: livePartition.productName || calc.getAttribute('data-product-name') || productNameFromCalc(calc, meta),
 category: 'Telescopic partitions', details: livePartition.details,
 specs: livePartition.details.map(function (d) { return d.label + ': ' + d.value; }), area: readArea(),
 exactAmount: budgetAmount, amount: budgetAmount === null ? 'Custom quotation after measurements' : fmtINR(budgetAmount),
 range: {min: budgetAmount || 0, max: budgetAmount || 0},
 pageUrl: location.href, ts: Date.now(), telescopicEstimate: safePartition
 }, meta, calc);
 }
 var exact = readExactInr($('#calc-result-total'));
 if (!exact && calc) {
 var rowAmt = calc.querySelector('.row-amount-text');
 exact = readExactInr(rowAmt);
 }
 if (!exact) {
 var catalog = $('#wmCatalogCalc');
 if (catalog && catalog._lastCalc) exact = catalog._lastCalc.orderTotal || catalog._lastCalc.perPiece;
 if (window.__pergolaLastEstimate) exact = window.__pergolaLastEstimate.estimatedTotal;
 }
 var fold = calc && window.WoodenMaxAluminiumFold?.getEstimate?.(calc);
 if (!exact && !fold) return null;

 var details = readLabeledFields(calc);
 var catalog = $('#wmCatalogCalc');
 var calcKind = getCalcKind();
 var mirrorLive = (calcKind === 'catalog' && catalog && catalog._lastCalc) ? catalog._lastCalc : null;
 if (mirrorLive) {
 details = buildMirrorCalcDetails(catalog._lastCalc);
 }
 var est = window.__pergolaLastEstimate;
 if (est && (calcKind === 'pergola' || isPergolaPage())) {
 details = buildPergolaCalcDetails(est);
 }
 var calcWin = getCalcContainer();
 if (calcWin && calcWin.getAttribute('data-grill-calculator') == null && !isGlassRailingPage() &&
 !mirrorLive && calcKind !== 'pergola' && calcKind !== 'catalog' && !isPergolaPage()) {
 var pname = productNameFromCalc(calcWin, meta);
 var calcSnap = buildCalcSnapshotFromDom(calcWin, meta, exact);
 if (calcSnap && calcSnap.details.length) {
 details = calcSnap.details;
 } else {
 var stdWin = isShowerCalcDom()
 ? buildShowerCalcDetails(calcWin, exact)
 : buildStandardWindowCalcDetails(calcWin, exact);
 details = stdWin.length
 ? mergeDetailRows(pageLevelWindowDetails(meta, calcWin, pname), stdWin)
 : mergeDetailRows(pageLevelWindowDetails(meta, calcWin, pname), details);
 }
 }

 if (fold) details = mergeDetailRows(details, fold.details || []);
 var snap = attachCartItemIdentity({
 productKey: meta.key,
 productName: (mirrorLive && mirrorLive.pageTitle) ||
 (est && est.pergolaLineLabel) ||
 productNameFromCalc(calcWin, meta),
 category: inferCategoryFromPageUrl(typeof location !== 'undefined' ? location.href : '') ||
 meta.category || 'Products',
 details: details,
 specs: details.map(function (d) { return d.label + ': ' + d.value; }),
 area: readArea(),
 exactAmount: exact,
 amount: exact ? fmtINR(exact) : 'Price pending',
 pricePending: !!fold && !exact, foldingEstimate: fold || undefined,
 range: { min: exact, max: exact },
 pageUrl: location.href,
 ts: Date.now()
 }, meta, calcWin);
 if (mirrorLive) {
 snap.mirrorMeta = buildMirrorMetaPayload(catalog._lastCalc);
 }
 if (est && (calcKind === 'pergola' || isPergolaPage())) {
 snap.pergolaMeta = buildPergolaMetaPayload(est);
 }
 if (!mirrorLive && calcKind !== 'pergola' && calcKind !== 'catalog' && calcWin && !isPergolaPage()) {
 snap.calcSnapshot = buildCalcSnapshotFromDom(calcWin, meta, exact);
 }
 return snap;
 }

 function isMirrorCartItem (it) {
 if (!it) return false;
 return !!(it.category && /mirror profiles/i.test(String(it.category)));
 }

 function isCartAllMirror (cart) {
 if (window.WoodenMaxRazorpay && window.WoodenMaxRazorpay.isCartAllMirror) {
 return window.WoodenMaxRazorpay.isCartAllMirror(cart);
 }
 return cart.length > 0 && cart.every(isMirrorCartItem);
 }

 function isCartMixed (cart) {
 if (window.WoodenMaxRazorpay && window.WoodenMaxRazorpay.isCartMixed) {
 return window.WoodenMaxRazorpay.isCartMixed(cart);
 }
 if (!cart.length) return false;
 var hm = cart.some(isMirrorCartItem);
 var ho = cart.some(function (it) { return !isMirrorCartItem(it); });
 return hm && ho;
 }

 // Checkout is optional and only applies to a complete, positively priced set.
 function canPayFull (rows) {
 return Array.isArray(rows) && rows.length > 0 && !isCartMixed(rows) &&
   !windowEstimateCart(rows) && !hasTelescopicEstimate(rows) &&
   rows.every(function (it) {
     return it && !isExplicitPricePending(it) && !it.localQuote &&
       !/iron-safety-grills(?:[/?#-]|$)/i.test(String(it.pageUrl || it.key || "")) &&
       Number.isFinite(it.exactAmount) && it.exactAmount > 0 &&
       Number.isSafeInteger(Math.round(it.exactAmount * 100));
   }) && Number.isSafeInteger(Math.round(cartGrandTotal(rows).exact * 100)) &&
   Math.round(cartGrandTotal(rows).exact) >= 1;
 }

 function fullPaymentMode (rows) {
 return isCartAllMirror(rows) ? 'mirror_full' : 'order_full';
 }

 function getCartPaymentPlan (rows, choice) {
 if (!canPayFull(rows)) return { mode: null, amountInr: 0 };
 var mode = fullPaymentMode(rows);
 if (mode !== choice) return { mode: null, amountInr: 0 };
 var provider = window.WoodenMaxRazorpay;
 if (provider && typeof provider.buildPaymentPlan === 'function') {
 var plan = provider.buildPaymentPlan(rows, mode);
 if (plan.mode !== mode || plan.amountInr !== Math.round(cartGrandTotal(rows).exact)) return { mode: null, amountInr: 0 };
 return plan;
 }
 var subtotal = Math.round(cartGrandTotal(rows).exact);
 return { mode: mode, amountInr: subtotal, amountPaise: subtotal * 100 };
 }

 function sumMirrorPackingInr (items) {
 var total = 0;
 (items || []).forEach(function (it) {
 if (!it.mirrorMeta) return;
 if (it.mirrorMeta.packing) {
 total += (it.mirrorMeta.packingAmt || 500) * (it.mirrorMeta.qty || 1);
 }
 });
 return total;
 }

 function buildOrderTimelineRows (paymentMode, items) {
 var allMirror = isCartAllMirror(items || []);
 var mixed = isCartMixed(items || []);

 if (paymentMode === 'mirror_full') {
 return [
 { label: 'Day 0', value: 'Full order payment received — manufacturing queued (your exact calculator sizes)' },
 { label: 'Day 1–2', value: 'Order confirmation call · verify width, height, LED, sensor & packing' },
 { label: 'Day 3–10', value: 'Fabrication at Hyderabad factory strictly as per sizes you entered (custom, not ready stock)' },
 { label: 'Day 8–12', value: 'QC · export packing (if ticked) · dispatch paperwork' },
 { label: 'Dispatch', value: 'Typically 10–15 days from order date — pack & dispatch from factory, then transit to your city' },
 { label: 'Refund', value: 'Full order amount: non-refundable after 3 days (processing starts). Only products supplied — no cash refund after that.' },
 { label: 'GST', value: '18% on basic value — extra unless already included in paid amount' }
 ];
 }

 if (paymentMode === 'order_full') {
 return [
 { label: 'Order', value: 'Full payment received for the priced configurations' },
 { label: 'Before production', value: 'Confirm final sizes, options and dispatch schedule' },
 { label: 'GST and freight', value: 'Shown separately where applicable' }
 ];
 }

 if (allMirror && !mixed) {
 return [
 { label: 'Day 0', value: '₹1,000 booking received — mirror order slot reserved' },
 { label: 'Day 1–2', value: 'Confirmation call · exact calculator sizes noted for production' },
 { label: 'Before production', value: 'Balance (order total − ₹1,000) + GST as applicable — then manufacturing starts' },
 { label: 'Manufacturing', value: 'Made to your exact sizes entered (custom fabrication)' },
 { label: 'Dispatch', value: '10–15 days after balance clearance — pack & dispatch from Hyderabad, then transit' },
 { label: 'Note', value: 'Booking does not start factory until balance is received unless agreed in writing' },
 { label: 'Refund', value: '₹1,000 booking is RETURNABLE before production starts. Balance/order payment: non-refundable after 3 days once processing begins.' }
 ];
 }

 return [
 { label: 'Day 0', value: '₹1,000 booking received — project slot reserved (mixed estimate: booking terms apply to entire order)' },
 { label: 'Day 1–3', value: 'site assessment scheduled · final measurements on site' },
 { label: 'Day 3–5', value: 'Final site approval · binding BOQ for all saved configurations' },
 { label: 'Day 5–7', value: '50% advance against approved BOQ · production starts' },
 { label: 'Week 3–4', value: 'Factory completion · 40% before dispatch' },
 { label: 'Week 4+', value: '10% on installation completion · balance as per approved BOQ' }
 ];
 }

 function buildOrderPolicyRows (items, subtotalExact, paymentMeta) {
 var freeTransport = subtotalExact >= 1500000;
 var packingTotal = sumMirrorPackingInr(items);
 var mixed = isCartMixed(items);
 var allMirror = isCartAllMirror(items);
 var isFullMirror = paymentMeta && paymentMeta.payment_mode === 'mirror_full';

 var rows = [
 { label: 'Quote validity', value: '7 days from payment / receipt date' },
 { label: 'GST @ 18%', value: 'Always extra on basic value unless explicitly marked incl. GST' },
 { label: 'Transportation', value: freeTransport
 ? 'at no charge — order ≥ ₹15 L & site within 1,000 km road from Hyderabad'
 : 'Extra at actuals — is included when order ≥ ₹15 L & within 1,000 km of Hyderabad' },
 { label: 'Warranty', value: 'Mirror hardware 1 yr · profiles as per page policy · windows 10/5/2 yr where applicable' }
 ];

 if (mixed) {
 rows.unshift(
 { label: 'Mixed estimate rule', value: 'Only ₹1,000 booking online. Full BOQ, site approval & balance for ALL items (mirror + windows) together.' },
 { label: 'Site approval', value: 'Mandatory site assessment & final approval before factory release for non-mirror items; mirror sizes from calculator noted in BOQ.' },
 { label: 'Payment terms (balance)', value: '50% advance on approved BOQ · 40% before dispatch · 10% on install completion' }
 );
 } else if (allMirror && isFullMirror) {
 rows.unshift(
 { label: 'Mirror order', value: 'Paid amount = calculator exact sizes (pre-GST). Production only for dimensions you entered.' },
 { label: 'Dispatch lead time', value: '10–15 days from order date for pack & dispatch (custom fabrication, not stock)' },
 { label: 'Balance due', value: 'GST @ 18% extra · transit per policy above' }
 );
 } else if (allMirror) {
 rows.unshift(
 { label: 'Mirror booking', value: '₹1,000 reserves slot · balance + GST before production · or pay full order amount instead' },
 { label: 'Dispatch lead time', value: '10–15 days after balance received — made to your exact sizes, then pack & dispatch' },
 { label: 'Sizes binding', value: 'Supply as per calculator inputs unless site assessment requested and sizes revised in writing' }
 );
 } else {
 rows.unshift(
 { label: 'Site approval', value: 'Final sizes confirmed on site before factory release' },
 { label: 'Payment terms (balance)', value: '50% advance on approved BOQ · 40% before dispatch · 10% on install completion' }
 );
 }

 if (packingTotal > 0 && isFullMirror) {
 rows.unshift({ label: 'Export packing', value: fmtINR(packingTotal) + ' included in order amount paid' });
 } else if (allMirror && !isFullMirror) {
 rows.push({ label: 'Export packing', value: packingTotal > 0
 ? fmtINR(packingTotal) + ' in calculator total — payable with balance'
 : 'Not selected — tick in calculator (₹500/pc) if needed' });
 }

 return rows;
 }

 /** Cancellation & refund — booking returnable; full order non-refundable after 3 days. */
 function buildRefundPolicyRows (paymentMode) {
 var isFullOrder = paymentMode === 'mirror_full' || paymentMode === 'order_full';
 if (!isFullOrder) {
 return [
 { label: '₹1,000 booking fee', value: 'RETURNABLE — refundable if you cancel before WoodenMax starts order processing / production for your project. Quote Payment ID when requesting refund.' },
 { label: 'Full order amount (later)', value: 'When you pay balance or full order: NON-REFUNDABLE after 3 calendar days from that payment (material cutting & processing starts). After 3 days only product supply — no cash refund.' },
 { label: 'Contact', value: '+91 78953 28080 · info@woodenmax.com · mention Receipt / Payment ID' }
 ];
 }
 return [
 { label: 'Full order payment', value: 'NON-REFUNDABLE after 3 calendar days from payment date. Within 3 days: cancellation only if factory work (material cutting, fabrication, etc.) has NOT started — contact us immediately with Payment ID.' },
 { label: 'Why 3 days', value: 'Order processing usually begins within 3 days — custom sizes to your exact dimensions; materials cannot be reused or resold.' },
 { label: 'After 3 days', value: 'No return of money — only supply of products as per confirmed order. Cash refund not available.' },
 { label: '₹1,000 booking (if paid earlier)', value: 'Booking amount remains RETURNABLE only before production starts; adjusted in order or refunded if entire order cancelled before processing.' },
 { label: 'Contact', value: '+91 78953 28080 · info@woodenmax.com' }
 ];
 }

 function makeReceiptNumber () {
 var d = new Date();
 var ymd = '' + d.getFullYear() +
 String(d.getMonth() + 1).padStart(2, '0') +
 String(d.getDate()).padStart(2, '0');
 return 'WMX/RCPT/' + ymd + '/' + Math.floor(1000 + Math.random() * 9000);
 }

 function buildPaymentReceiptHtml (lead, items, paymentMeta) {
 var today = new Date();
 var dateStr = today.toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: '2-digit' });
 var subtotalExact = 0;
 items.forEach(function (it) { subtotalExact += itemExactAmount(it); });
 var gstExact = Math.round(subtotalExact * 0.18);
 var paidInr = paymentMeta.paid_amount_inr || paymentMeta.paidAmountInr || 1000;
 var isMirror = paymentMeta.payment_mode === 'mirror_full';
 var rows = items.map(function (it, i) {
 return '<tr><td>' + (i + 1) + '</td><td>' + escapeHtml(displayProductName(it)) +
 '<br><small>' + escapeHtml((it.details || []).map(function (d) {
 return d.label + ': ' + d.value;
 }).join(' · ')) + '</small></td><td class="is-numeric">' + fmtINR(itemExactAmount(it)) + '</td></tr>';
 }).join('');

 var timeline = buildOrderTimelineRows(paymentMeta.payment_mode, items).map(function (r) {
 return '<li><strong>' + escapeHtml(r.label) + '</strong> — ' + escapeHtml(r.value) + '</li>';
 }).join('');

 return (
 '<div class="pdf-doc wm-receipt-doc">' +
 '<div class="pdf-header">' +
 '<div class="pdf-brand-text"><strong>WoodenMax</strong><br>Order confirmation</div>' +
 '<div class="pdf-meta-block">' +
 '<div class="row"><span class="label">Order No.</span><span class="value">' + escapeHtml(paymentMeta.receipt_no || paymentMeta.order_no || '—') + '</span></div>' +
 '<div class="row"><span class="label">Date</span><span class="value">' + escapeHtml(dateStr) + '</span></div>' +
 '<div class="row"><span class="label">Payment ID</span><span class="value">' + escapeHtml(paymentMeta.payment_id || '—') + '</span></div>' +
 '</div>' +
 '</div>' +
 '<p><strong>This is your paid order receipt</strong> (not a product page). Keep it for your records.</p>' +
 '<p><strong>Bill to:</strong> ' + escapeHtml(lead.name || '—') + ' · ' + escapeHtml(lead.mobile || '—') +
 (lead.email ? ' · ' + escapeHtml(lead.email) : '') +
 (lead.city ? ' · ' + escapeHtml(lead.city) : '') + '</p>' +
 '<table class="pdf-spec-mini"><thead><tr><th>#</th><th>Item</th><th>Amount</th></tr></thead><tbody>' + rows + '</tbody></table>' +
 '<p><strong>Amount paid online:</strong> ' + fmtINR(paidInr) +
 (isMirror ? ' (calculator total · pre-GST)' : ' (booking fee · balance after site approval)') + '</p>' +
 (!isMirror
 ? '<p>Calculator subtotal reference: ' + fmtINR(subtotalExact) + ' · GST extra: ' + fmtINR(gstExact) + '</p>'
 : '<p>GST @ 18% extra: ' + fmtINR(gstExact) + ' · Grand incl. GST: ' + fmtINR(subtotalExact + gstExact) + '</p>') +
 '<h3>Order timeline</h3><ol class="wm-receipt-timeline">' + timeline + '</ol>' +
 '<h3>Cancellation &amp; refund</h3><ul class="wm-receipt-timeline">' +
 buildRefundPolicyRows(paymentMeta.payment_mode).map(function (r) {
 return '<li><strong>' + escapeHtml(r.label) + '</strong> — ' + escapeHtml(r.value) + '</li>';
 }).join('') +
 '</ul>' +
 '<p class="cart-foot-note">WoodenMax Architectural Elements · GSTIN 36ARWPA9740L1Z3 · +91 78953 28080</p>' +
 '</div>'
 );
 }

 function ensurePaymentReceiptStage () {
 var stage = document.getElementById('wmPaymentReceiptStage');
 if (!stage) {
 stage = document.createElement('div');
 stage.id = 'wmPaymentReceiptStage';
 stage.setAttribute('aria-hidden', 'true');
 stage.className = 'wm-payment-receipt-stage';
 document.body.appendChild(stage);
 }
 return stage;
 }

 function printPaymentReceipt (lead, items, paymentMeta) {
 var html = buildPaymentReceiptHtml(lead, items, paymentMeta);
 var stage = ensurePaymentReceiptStage();
 stage.innerHTML = html;
 var orderLabel = (paymentMeta && (paymentMeta.receipt_no || paymentMeta.order_no)) || 'order';
 printHtmlInIframe({
 title: 'WoodenMax Order ' + orderLabel,
 containerId: 'wmPaymentReceiptStage',
 containerClass: 'wm-payment-receipt-stage',
 innerHtml: html,
 // Never fall back to window.print() — that prints the product SEO page
 // and Save-as-PDF gets a filename like "Aluminium Sliding Window Price…".
 allowPagePrintFallback: false,
 trackKind: 'payment_receipt',
 itemCount: (items && items.length) || 0,
 totalInr: paymentMeta && paymentMeta.paid_amount_inr
 });
 }

 // ---------- Sticky bar ----------
 function updateStickyBar (bar) {
 if (!bar) return;
 migrateStickyBarLayout(bar);
 var addSticky = bar.querySelector('[data-action="add-to-cart-sticky"]');
 var obsoleteBooking = bar.querySelector('[data-action="buy-booking"]');
 if (obsoleteBooking) obsoleteBooking.remove();
 var price = readPrice();
 var isGrill = isGrillCalcPage();
 var measured = getCalcContainer()?.telescopicEstimateStatus === 'measured_quote' ||
   (isGrill && document.querySelector('[data-grill-calculator]')?._wmGrillsCalc?.lastResults?.pricePending === true);
 var livePriceText = measured ? 'By quote' : price ? (typeof price === 'string' ? price : fmtINR(price)) : '';

 if (isGrill) configureGrillStickyBar(bar);

 if (price || measured) {
 if (addSticky) {
 addSticky.hidden = false;
 addSticky.classList.add('calc-sticky-add--cart');
 var addLabel = addSticky.querySelector('span');
 if (addLabel) addLabel.textContent = UI.saveSticky;
 }
 } else {
 if (addSticky) addSticky.hidden = true;
 }

 updateStickyViewEstimate(bar, livePriceText);
 syncCartBadges();
 trackLiveCalcIfNeeded();
 }
 function syncAddToCartRow () {
 var row = $('#calcActionRow');
 if (!row) return;
 row.hidden = readPrice() === null && getCalcContainer()?.telescopicEstimateStatus !== 'measured_quote';
 }

 function syncGrillAddButton () {
 var btn = document.getElementById('grill-add-to-quote');
 if (!btn) return;
 var hasPrice = !!readGrillQuoteSnapshot();
 btn.disabled = !hasPrice;
 btn.setAttribute('aria-disabled', hasPrice ? 'false' : 'true');
 btn.style.opacity = hasPrice ? '' : '0.55';
 btn.style.pointerEvents = hasPrice ? '' : 'none';
 var panel = document.querySelector('.grill-order-actions');
 var pay = panel?.querySelector('[data-grill-action="order-full"]');
 var pdf = panel?.querySelector('[data-grill-action="export-pdf"]');
 if (pay) {
 pay.hidden = !hasPrice || !canPayFull(currentSelectedRows());
 pay.style.display = pay.hidden ? 'none' : '';
 }
 if (pdf) pdf.disabled = !hasPrice;
 }

 // ---------- Cart ----------
 /**
 * Send the customer back to the page this item was configured on, and
 * remember which row they are editing. Re-saving there replaces that row.
 * The price always comes from the real calculator — we never recompute it.
 */
 function startItemEdit (itemId) {
 var s = store();
 if (!s || !itemId) return;
 var item = s.get(itemId);
 if (!item || !item.pageUrl) return;
 s.setEditing(itemId);
 if (cartItemPagePath(item) === livePagePath()) {
 closeSheet();
 showToast('info', 'Change the sizes / options below, then tap <strong>' + UI.saveSticky + '</strong> to update this line.');
 if (item.gateEstimate) { document.dispatchEvent(new CustomEvent('wm-edit-gate-estimate')); return; }
 if (item.weosWindow) document.dispatchEvent(new CustomEvent('wm-weos-edit-window'));
 if (item.telescopicEstimate) document.dispatchEvent(new CustomEvent('wm-telescopic-edit', {detail:item.telescopicEstimate.selection}));
 if (item.grillSnapshot) document.querySelector('[data-grill-calculator]')?._wmGrillsCalc?.applyDesign?.(Object.assign({},item.grillSnapshot,{qty:grillCartQty(item),dividers:item.hasDividers?'yes':'no'}));
 var c = item.weosWindow ? document.querySelector('#domal-weos-preview, [data-estimate-only]') : getCalcContainer();
 if (c) setTimeout(function () { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 250);
 return;
 }
 window.location.href = item.pageUrl;
 }

 /**
 * The row being edited, but only if it belongs to this page — otherwise a
 * stale edit flag from another product would swallow a new configuration.
 */
 function pendingEditTarget () {
 var s = store();
 if (!s) return null;
 var id = s.getEditing();
 if (!id) return null;
 var item = s.get(id);
 if (!item) { s.clearEditing(); return null; }
 if (cartItemPagePath(item) !== livePagePath()) return null;
 return item;
 }

 function addCurrentToCart () {
 var snaps = readAllRowSnapshots();
 if (!snaps.length) {
 var single = readQuoteSnapshot();
 if (single) snaps = [single];
 }
 if (!snaps.length) return null;
 var s = store();
 if (!s) return null;

 var editTarget = pendingEditTarget();
 snaps.forEach(function (snap, i) {
 if (editTarget && i === 0) {
 s.update(editTarget.itemId, snap);
 s.clearEditing();
 return;
 }
 if (isGrillCartItem(snap)) {
 addGrillSnapToStore(snap);
 } else {
 s.add(snap);
 }
 });
 syncCartBadges();
 return snaps[snaps.length - 1];
 }

 function removeFromCart (id) {
 var s = store();
 if (s) s.remove(id);
 var cart = readCart();
 syncCartBadges();
 try {
 if (typeof window.trackEstimateItemRemoved === 'function') {
 window.trackEstimateItemRemoved(cart.length);
 }
 } catch (eRem) { /* optional */ }
 return cart;
 }

 function cartGrandTotal (cart) {
 var exact = 0;
 cart.forEach(function (it) {
 exact += itemExactAmount(it);
 });
 return { min: exact, max: exact, exact: exact };
 }

 // ---------- Sheet rendering ----------
 function ensureCartSheetLayout () {
 var panel = document.querySelector('#calcBottomSheet .calc-sheet-panel');
 if (!panel || panel.querySelector('#calcSheetActions')) return;
 var body = document.getElementById('calcSheetBody');
 if (!body || body.closest('.calc-sheet-scroll')) return;

 var actions = document.createElement('div');
 actions.className = 'calc-sheet-actions';
 actions.id = 'calcSheetActions';
 actions.hidden = true;

 var scroll = document.createElement('div');
 scroll.className = 'calc-sheet-scroll';
 scroll.id = 'calcSheetScroll';

 panel.insertBefore(actions, body);
 panel.replaceChild(scroll, body);
 scroll.appendChild(body);
 }

 function hasGateEstimate (cart) { return cart.some(function (it) { return !!it?.gateEstimate; }); }

 function hasTelescopicEstimate (cart) { return (cart || []).some(function (it) { return !!it?.telescopicEstimate; }); }

 function windowEstimateCart (cart) {
 return hasGateEstimate(cart) || hasWeosWindow(cart) || cart.some(function (it) {
   return it && (it.telescopicEstimate || /aluminium windows/i.test(String(it.category || '')));
 });
 }

 function domesticOrderEstimate (cart) {
 if (!cart.length || hasTelescopicEstimate(cart) || !windowEstimateCart(cart) || cart.some(function (it) {
   var w = it && it.weosWindow;
   return !it || !!localWindowAmount(it) || (w && (w.serviceScope === 'supply_only' ||
     (w.selection && w.selection.market && w.selection.market !== 'IN')));
 })) return null;
 var amounts = cart.map(function (it) {
   return Math.round((itemIndicativeAmount(it) || itemExactAmount(it)) * 100);
 });
 var subtotalPaise = amounts.reduce(function (sum, amount) { return sum + amount; }, 0);
 if (!Number.isSafeInteger(subtotalPaise) || subtotalPaise <= 0) return null;
 var gstPaise = Math.round(subtotalPaise * .18);
 var result = { subtotalPaise: subtotalPaise, gstPaise: gstPaise, totalPaise: subtotalPaise + gstPaise };
 if (amounts.some(function (amount) { return !(amount > 0); })) result.hasUnpriced = true;
 return result;
 }

 function estimateOpeningMm (it) {
 var spec = it.foldingEstimate || it.telescopicEstimate || it.gateEstimate;
 var selection = it.weosWindow && it.weosWindow.selection;
 var width = Number((spec && spec.widthMm) || (selection && selection.width));
 var height = Number((spec && spec.heightMm) || (selection && selection.height));
 return width > 0 && height > 0 && Number.isFinite(width) && Number.isFinite(height) ? {width:width,height:height} : null;
 }

 function estimatePublicDetails (it) {
 var rows = customerQuoteDetails(it);
 var t = it.telescopicEstimate;
 if (t && Array.isArray(t.details)) {
   var seen = new Set(rows.map(function (row) { return String(row.label || '').trim().toLowerCase(); }));
   customerQuoteDetails(Object.assign({}, it, {details:t.details})).forEach(function (row) {
     var key = String(row.label || '').trim().toLowerCase();
     if (key && !seen.has(key)) { rows.push(row); seen.add(key); }
   });
 }
 var s = t && t.selection;
 if (!s || rows.some(function (r) { return /^(?:stack side|panel stack|opening direction)$/i.test(String(r.label || '').trim()); })) return rows;
 var layout = rows.find(function (r) { return /^(?:layout|configuration)$/i.test(String(r.label || '').trim()); });
 var choice = String(layout ? layout.value || '' : s.configuration || '').trim();
 var stack = /^2\s*\+\s*2(?:\b|$)/.test(choice) ? 'Centre opening' :
   s.stackSide === 'left' ? 'Left' : s.stackSide === 'right' ? 'Right' : '';
 if (stack) rows.push({label:'Stack side',value:stack});
 return rows;
 }

 function inquiryLineText (it, index) {
 var dims = estimateOpeningMm(it);
 var area = String(it.area || '').trim();
 var detailRows = estimatePublicDetails(it);
 var qty = cartItemQtyLabel(it);
 var lines = [(index + 1) + '. ' + displayProductName(it)];
 if (dims) lines.push('Opening (W × H): ' + dims.width + ' × ' + dims.height + ' mm');
 if (area) lines.push((/sq\s*(?:ft|m)|\bsft\b|\brft\b|\bkg\b/i.test(area) ? 'Area / measurement: ' : 'Size / area: ') + area);
 detailRows.forEach(function (r) {
   var label = String(r.label || '').trim();
   var value = String(r.value == null ? '' : r.value).trim();
   if (!value || (/^(?:qty|quantity)$/i.test(label) && value === String(qty)) ||
       (dims && /^(?:opening|opening size|size|dimensions|window size)$/i.test(label) &&
         /^\s*[\d,.]+\s*[×x]\s*[\d,.]+\s*mm\s*$/i.test(value)) ||
       (/^(?:area|size|area \/ size)$/i.test(label) && value === area) ||
       /^(?:internal\b|supplier cost\b|margin\b|raw cost\b|actual cost\b|shop cost\b)/i.test(label) ||
       /^data:image\//i.test(value)) return;
   lines.push((label ? label + ': ' : '') + value);
 });
 lines.push('Qty ' + qty);
 lines.push('Amount: ' + itemAmountLabel(it));
 return lines.join('\n');
 }

 // An estimate starts a site-measurement conversation, not a payment.
 function buildOrderReviewText (cart) {
 var lines = ['WoodenMax site visit request', 'Please confirm site measurements and the final quotation, including delivery and installation scope.'];
 var lead = readLead() || {};
 var site = [lead.city, lead.pincode].filter(Boolean).join(' · ');
 lines.push(site ? 'Delivery site: ' + site : 'Delivery PIN / destination: Please add');
 cart.forEach(function (it, index) {
   lines.push('', inquiryLineText(it, index));
 });
 var total = domesticOrderEstimate(cart);
 if (total) {
   lines.push('', 'Subtotal: ' + windowEstimateMoney(total.subtotalPaise / 100));
   lines.push('GST (18%): ' + windowEstimateMoney(total.gstPaise / 100));
   lines.push((total.hasUnpriced ? 'Priced items incl. GST (before freight): ' : 'Estimated total incl. GST (before freight): ') + windowEstimateMoney(total.totalPaise / 100));
 } else if (hasTelescopicEstimate(cart)) {
   lines.push('', 'Telescopic prices are estimates before GST. Delivery and fitting follow the service scope stated above.');
 }
 return lines.join('\n');
 }

 function buildCartActionsHtml (cart) {
 var total = cartGrandTotal(cart);
 var subExact = total.exact;
 var allMirror = isCartAllMirror(cart);
 var mixed = isCartMixed(cart);
 var hasUnpriced = cart.some(isExplicitPricePending);
 var canMirrorPay = canPayFull(cart);
 var orderEstimate = domesticOrderEstimate(cart);
 var estimateOnly = windowEstimateCart(cart);
 var orderButton = '<button type="button" class="cart-action-btn cart-action-btn--buy" data-cart-action="request-order" aria-describedby="cartOrderReviewNote">' +
 ((hasGateEstimate(cart) || hasTelescopicEstimate(cart)) ? 'Request on WhatsApp' : estimateOnly ? 'Site Visit on WhatsApp' : 'Request on WhatsApp') + '</button>';

 var html =
 '<div class="cart-actions-bar">' +
 '<div class="cart-actions-summary">' +
 '<span class="cart-actions-summary-label">' + (hasUnpriced || hasTelescopicEstimate(cart) ? 'Priced items subtotal' : hasWeosPending(cart) ? 'Estimate subtotal' : 'Subtotal') + ' · ' + cart.length + ' item' + (cart.length === 1 ? '' : 's') + '</span>' +
 '<span class="cart-actions-summary-value">' + (quoteLocalSummary(cart) || (hasUnpriced && !subExact ? 'Price pending' : hasTelescopicEstimate(cart) && !(subExact + cart.reduce(function (n, it) { return n + itemIndicativeAmount(it); }, 0) > 0) ? 'Custom quotation' : fmtINR(subExact + cart.reduce(function (n, it) { return n + itemIndicativeAmount(it); }, 0)))) + '</span>' +
 '</div>' +
 (orderEstimate ? '<div class="cart-actions-tax"><span>GST (18%): ' + escapeHtml(windowEstimateMoney(orderEstimate.gstPaise / 100)) +
 '</span><strong>' + (orderEstimate.hasUnpriced ? 'Priced items incl. GST: ' : 'Estimated total incl. GST: ') + escapeHtml(windowEstimateMoney(orderEstimate.totalPaise / 100)) +
 '</strong></div>' : '') +
 '<div class="cart-actions-grid">';

 html +=
 '<button type="button" class="cart-action-btn cart-action-btn--pdf" data-cart-action="export-pdf">' +
 '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="M9 15l3 3 3-3"/></svg>' +
 '<span>Download PDF</span>' +
 '</button>';

 if (canMirrorPay) {
 html +=
 '<button type="button" class="cart-action-btn cart-action-btn--buy" data-cart-action="book-order" data-pay-choice="' + fullPaymentMode(cart) + '">' +
 '<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>' +
 '<span>Pay Full Amount</span>' +
 '</button>' +
 '</div>';
 } else {
 html += orderButton + '</div>' +
 '<p id="cartOrderReviewNote" class="cart-order-note">' +
 (estimateOnly ? 'Final measurements, delivery and price will be confirmed after the site visit.' :
 'Final price and delivery are confirmed on WhatsApp before payment.') + '</p>';
 }

 html += '<div class="cart-actions-share">';
 if (canMirrorPay) html +=
 '<button type="button" class="cart-share-wa cart-share-wa--compact" data-cart-action="share-whatsapp">' +
 '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 0C5.373 0 0 5.373 0 12c0 2.11.547 4.091 1.507 5.818L0 24l6.335-1.662A11.944 11.944 0 0 0 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z"/></svg>' +
 'WhatsApp' +
 '</button>';
 html +=
 '<button type="button" class="cart-share-email cart-share-email--compact" data-cart-action="' + (estimateOnly ? 'export-pdf' : 'share-email') + '">' +
 '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>' +
 (estimateOnly ? 'Share PDF' : 'Email') +
 '</button>' +
 '<button type="button" class="cart-action-btn cart-action-btn--ghost cart-action-btn--mini" data-cart-action="add-more">' + UI.addMore + '</button>' +
 '</div>' +
 '</div>';

 return html;
 }

 function renderSheet () {
 ensureCartSheetLayout();
 var sheet = $('#calcBottomSheet');
 if (!sheet) return;
 var body = document.getElementById('calcSheetBody');
 var actionsEl = document.getElementById('calcSheetActions');
 var count = sheet.querySelector('#calcSheetCount');
 var cart = readCart();

 if (count) count.textContent = '(' + cart.length + ')';

 if (!cart.length) {
 if (actionsEl) {
 actionsEl.hidden = true;
 actionsEl.innerHTML = '';
 }
 if (!body) return;
 body.innerHTML =
 '<div class="cart-empty">' +
 '<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>' +
 '<strong>' + UI.emptyTitle + '</strong>' +
 '<p>' + UI.emptyBody + '</p>' +
 '</div>' +
 '<div class="cart-cta-stack cart-cta-stack--empty">' +
 '<button type="button" class="cart-cta-secondary" data-cart-action="close">Continue Configuring</button>' +
 '</div>';
 return;
 }

 if (actionsEl) {
 actionsEl.hidden = false;
 actionsEl.innerHTML = buildCartActionsHtml(cart);
 }

 if (!body) return;

 var html = '<div class="cart-items-heading">' + UI.savedHeading + '</div>';
 cart.forEach(function (it) {
 var details = customerQuoteDetails(it);
 html += '<div class="cart-item" data-cart-id="' + escapeHtml(it.id) + '">' +
 '<div class="cart-item-head">' +
 '<div class="cart-item-title">' + escapeHtml(displayProductName(it)) + '</div>' +
 (it.category ? '<span class="cart-item-cat">' + escapeHtml(it.category) + '</span>' : '') +
 '</div>' +
 '<div class="cart-item-amount">' + escapeHtml((it.weosWindow || it.telescopicEstimate || isExplicitPricePending(it)) ? itemAmountLabel(it) : it.amount) + '</div>' +
 (it.area ? '<div class="cart-item-area"><strong>' + (it.category === 'Glass Railing' ? 'Run length:' : 'Area / size:') + '</strong> ' + escapeHtml(it.area) + '</div>' : '') +
 (it.telescopicEstimate && it.telescopicEstimate.drawing?.length < 100000 &&
  /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(it.telescopicEstimate.drawing)
  ? '<img class="cart-gate-drawing" width="216" height="122" alt="Saved partition elevation and plan" src="' + escapeHtml(it.telescopicEstimate.drawing) + '">' : '') +
 (it.foldingEstimate && it.foldingEstimate.drawing?.length < 100000 && /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(it.foldingEstimate.drawing)
  ? '<img class="cart-gate-drawing" width="216" height="122" alt="Saved folding door design" src="' + escapeHtml(it.foldingEstimate.drawing) + '">' : '') +
 (it.gateEstimate && /^data:image\/svg\+xml;base64,[A-Za-z0-9+/]+={0,2}$/.test(it.gateEstimate.drawing || '') &&
   it.gateEstimate.drawing.length < 100000
   ? '<img class="cart-gate-drawing" width="216" height="122" alt="Saved gate design preview" src="' + escapeHtml(it.gateEstimate.drawing) + '">'
   : '') +
 '<dl class="cart-item-details">' +
 details.slice(0, 20).map(function (d) {
 return '<div class="cart-detail-row"><dt>' + escapeHtml(d.label) + '</dt><dd>' + escapeHtml(d.value) + '</dd></div>';
 }).join('') +
 '</dl>' +
 '<div class="cart-item-actions">' +
 (it.pageUrl
 ? '<button type="button" data-cart-action="edit" data-cart-id="' + escapeHtml(it.id) + '">Edit</button>'
 : '') +
 '<button type="button" data-cart-action="remove" data-cart-id="' + escapeHtml(it.id) + '">Remove</button>' +
 '</div>' +
 '</div>';
 });

 if (!windowEstimateCart(cart) && !hasTelescopicEstimate(cart)) {
 var subExact = cartGrandTotal(cart).exact;
 var freeTransport = subExact >= 1500000;
 var gstMid = Math.round(subExact * 0.18);
 var allMirror = isCartAllMirror(cart);
 var mixed = isCartMixed(cart);

 html += '<div class="cart-policy-block">' +
 '<div class="cart-policy-row">' +
 '<span class="cart-policy-key">GST @ 18% <em>(always extra)</em></span>' +
 '<span class="cart-policy-val">+ ' + fmtINR(gstMid) + ' (mid)</span>' +
 '</div>' +
 '<div class="cart-policy-row">' +
 '<span class="cart-policy-key">Transportation</span>' +
 '<span class="cart-policy-val ' + (freeTransport ? 'is-free' : 'is-extra') + '">' +
 (freeTransport
 ? '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:3px"><path d="m9 12 2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>at no charge (this order)'
 : 'At actuals') +
 '</span>' +
 '</div>' +
 '<p class="cart-policy-note">' +
 (freeTransport
 ? 'Included transport applies because your order is ≥ <strong>₹15 Lakh</strong>. Site must be within <strong>1,000 km</strong> by road from our Hyderabad branch.'
 : 'Transport is included when (a) order ≥ <strong>₹15 Lakh</strong> AND (b) site is within <strong>1,000 km</strong> of Hyderabad branch.') +
 '</p>' +
 '</div>';

 html += '<p class="cart-foot-note">GST and transport charges are shown separately. ' +
 '<a href="/policies/gst-transport-policy" target="_blank" rel="noopener">Policy →</a></p>';
 } else {
 var exports = cart.some(function (it) { return it.weosWindow && it.weosWindow.serviceScope === 'supply_only'; });
 html += '<p class="cart-foot-note">' + (exports
   ? 'Export supply only. Freight and destination charges are confirmed separately.'
   : 'Prices shown are estimates. Freight and final order details are confirmed before payment.') + '</p>';
 }
 body.innerHTML = html;
 }

 // ---------- Sheet open/close ----------
 function releaseDialogFocus (container, fallbackEl) {
 if (!container) return;
 var active = document.activeElement;
 if (!active || !container.contains(active)) return;
 var target = sheetReturnFocusEl || fallbackEl || document.getElementById('wmGlobalQuoteCart');
 if (target && typeof target.focus === 'function') {
 try { target.focus({ preventScroll: true }); } catch (e1) { target.focus(); }
 } else {
 active.blur();
 }
 }

 function syncFabOverlayBodyClasses () {
 var sheet = $('#calcBottomSheet');
 var modal = $('#calcFormModal');
 document.body.classList.toggle('calc-sheet-open', !!(sheet && sheet.classList.contains(SHEET_OPEN)));
 document.body.classList.toggle('calc-form-open', !!(modal && modal.classList.contains(MODAL_OPEN)));
 if (window.WMFloatingCalcButton && typeof window.WMFloatingCalcButton.refresh === 'function') {
 window.WMFloatingCalcButton.refresh();
 } else {
 document.dispatchEvent(new CustomEvent('wm-fab-overlay-change'));
 }
 }

 function openSheet () {
 var sheet = $('#calcBottomSheet');
 if (!sheet) return;
 sheetReturnFocusEl = document.activeElement;
 renderSheet();
 sheet.classList.add(SHEET_OPEN);
 sheet.setAttribute('aria-hidden', 'false');
 document.documentElement.style.overflow = 'hidden';
 document.body.style.overflow = 'hidden';
 try {
 if (typeof window.trackEstimateOpened === 'function') {
 window.trackEstimateOpened(readCart().length);
 }
 } catch (eTrack) { /* optional */ }
 if (typeof ensureRazorpayModule === 'function') {
 ensureRazorpayModule().catch(function () {});
 }
 setTimeout(function () {
 var closeBtn = sheet.querySelector('.calc-sheet-close');
 if (closeBtn && typeof closeBtn.focus === 'function') closeBtn.focus({ preventScroll: true });
 }, 80);
 syncFabOverlayBodyClasses();
 }
 function closeSheet () {
 var sheet = $('#calcBottomSheet');
 if (!sheet) return;
 sheet.classList.remove(SHEET_OPEN);
 releaseDialogFocus(sheet);
 sheet.setAttribute('aria-hidden', 'true');
 sheetReturnFocusEl = null;
 if (!$('#calcFormModal.is-open')) {
 document.documentElement.style.overflow = '';
 document.body.style.overflow = '';
 }
 syncFabOverlayBodyClasses();
 }

 // ---------- Form modal ----------
 function payHelpHtmlLive () {
 return (
 '<strong class="calc-pay-help-mode">Live payment</strong>' +
 '<p class="calc-pay-help-note">A real charge will be made. After a successful payment you will receive a receipt by email.</p>' +
 '<ul>' +
 '<li><strong>UPI:</strong> On desktop, scan the QR code with PhonePe, Google Pay or Paytm. On mobile, complete payment in your UPI app.</li>' +
 '<li><strong>Card / Netbanking:</strong> Use an Indian debit card, credit card, or netbanking login.</li>' +
 '<li>Need help? Call or WhatsApp <strong>+91 78953 28080</strong> with your Payment ID.</li>' +
 '</ul>'
 );
 }

 function payHelpHtmlTest () {
 return (
 '<strong class="calc-pay-help-mode">Test mode</strong>' +
 '<p class="calc-pay-help-note">No real money is charged (Razorpay test keys).</p>' +
 '<ul>' +
 '<li><strong>Netbanking / Card:</strong> Preferred for testing — use test card <code>5267 3181 8797 5449</code>.</li>' +
 '<li><strong>UPI QR:</strong> Often fails in test mode; it works with live keys.</li>' +
 '</ul>'
 );
 }

 function payHelpHtmlPending () {
 return (
 '<strong class="calc-pay-help-mode">Secure online payment</strong>' +
 '<p class="calc-pay-help-note">Choose a payment option and continue to Razorpay. The payment amount and mode are confirmed at checkout.</p>' +
 '<ul>' +
 '<li><strong>UPI:</strong> Pay with your supported UPI app.</li>' +
 '<li><strong>Card / Netbanking:</strong> Use an eligible debit or credit card, or netbanking.</li>' +
 '</ul>'
 );
 }

 function syncPayHelpContent (mode) {
 var payHelp = $('#calcPayHelp');
 if (!payHelp) return;
 payHelp.innerHTML = mode === 'live' ? payHelpHtmlLive() : mode === 'test' ? payHelpHtmlTest() : payHelpHtmlPending();
 payHelp.classList.toggle('calc-pay-help--live', mode === 'live');
 payHelp.classList.toggle('calc-pay-help--test', mode === 'test');
 }

 function syncBookOrderFormUi (items) {
 var modal = $('#calcFormModal');
 var plan = getCartPaymentPlan(items, fullPaymentMode(items));
 if (!modal || !plan.mode) return false;
 var title = $('#calcFormTitle');
 var intro = $('#calcFormIntro');
 var submitLabel = $('#calcFormSubmit')?.querySelector('.calc-form-submit-label');
 var payHelp = $('#calcPayHelp');
 if (title) title.textContent = 'Review Full Payment';
 if (intro) intro.textContent = items.length + ' configuration' + (items.length === 1 ? '' : 's') +
   ' · ' + fmtINR(plan.amountInr) + ' before GST and transport. Review the details before continuing.';
 if (submitLabel) submitLabel.textContent = 'Pay ' + fmtINR(plan.amountInr);
 if (payHelp) {
 payHelp.hidden = false;
 syncPayHelpContent('pending');
 }
 return true;
 }

 // Attach the unified city/area/pincode autocomplete to the lead form's city
 // field. Idempotent + retries until js/pincode-lookup.js (WMPincode) is ready.
 function attachLeadLocation (attempt) {
 var form = $('#calcLeadForm');
 if (!form || form.getAttribute('data-wm-loc') === '1') return;
 var cityEl = form.elements && form.elements['city'];
 if (!cityEl) return;
 if (!window.WMPincode || !window.WMPincode.attachSingle) {
 if ((attempt || 0) < 25) setTimeout(function () { attachLeadLocation((attempt || 0) + 1); }, 200);
 return;
 }
 form.setAttribute('data-wm-loc', '1');
 window.WMPincode.attachSingle({
 input: cityEl,
 onChange: function (info) {
 if (form.elements['pincode']) form.elements['pincode'].value = info.pincode || '';
 if (form.elements['area']) form.elements['area'].value = info.area || '';
 if (form.elements['district']) form.elements['district'].value = info.district || '';
 if (form.elements['state']) form.elements['state'].value = info.state || '';
 }
 });
 }

 function openForm (intent, payChoice, selectedItems) {
 var modal = $('#calcFormModal');
 if (!modal) return;
 var items = selectedItems;
 if (!items && (intent === 'export-pdf' || intent === 'book-order')) items = snapshotItems(intent);
 if (intent === 'book-order' && !canPayFull(items)) {
 showToast('warn', 'This configuration needs a confirmed price before online payment. You can save it or download a PDF.');
 return;
 }
 if (intent === 'export-pdf' && (!items || !items.length)) {
 showToast('warn', 'Enter valid sizes before downloading a quote PDF.');
 return;
 }
 modal._wmSelectedItems = items ? JSON.parse(JSON.stringify(items)) : null;
 var title = $('#calcFormTitle');
 var intro = $('#calcFormIntro');
 var submit = $('#calcFormSubmit');
 var submitLabel = submit && submit.querySelector('.calc-form-submit-label');

 modal.setAttribute('data-intent', intent);

 if (intent === 'exact') {
 var payBlock = $('#calcPayChoiceBlock');
 if (payBlock) payBlock.hidden = true;
 var payHelpHide = $('#calcPayHelp');
 if (payHelpHide) payHelpHide.hidden = true;
 if (title) title.textContent = 'Get Exact Price';
 if (intro) intro.textContent = 'Share quick details and we will reveal the exact price for your configuration. No spam, we promise.';
 if (submitLabel) submitLabel.textContent = 'Show Exact Price';
 } else if (intent === 'book-order') {
 if (!syncBookOrderFormUi(modal._wmSelectedItems)) return;
 } else {
 var payBlock2 = $('#calcPayChoiceBlock');
 if (payBlock2) payBlock2.hidden = true;
 var payHelpHide2 = $('#calcPayHelp');
 if (payHelpHide2) payHelpHide2.hidden = true;
 if (title) title.textContent = 'Save & Export Quote PDF';
 if (intro) intro.textContent = 'Fill your details to download a branded WoodenMax quote PDF. We will email a copy too if you share an email.';
 if (submitLabel) submitLabel.textContent = 'Download Quote PDF';
 }

 // Prefill from previous lead capture
 var lead = readLead();
 if (lead) {
 var form = $('#calcLeadForm');
 if (form) {
 ['name','mobile','city','email','role','address','pincode','area','district','state'].forEach(function (k) {
 var f = form.elements[k];
 if (f && lead[k]) f.value = lead[k];
 });
 }
 }

 // Smart city/area/pincode autocomplete (same widget as contact + calculator forms)
 attachLeadLocation();

 modal.classList.add(MODAL_OPEN);
 modal.setAttribute('aria-hidden', 'false');
 document.documentElement.style.overflow = 'hidden';
 document.body.style.overflow = 'hidden';

 // Focus first empty field for nicer UX
 setTimeout(function () {
 var form = $('#calcLeadForm');
 if (!form) return;
 var first = form.querySelector('input:not([disabled]), select:not([disabled])');
 if (first) first.focus();
 }, 320);
 syncFabOverlayBodyClasses();
 }

 function closeForm () {
 var modal = $('#calcFormModal');
 if (!modal) return;
 modal._wmSelectedItems = null;
 modal.classList.remove(MODAL_OPEN);
 releaseDialogFocus(modal);
 modal.setAttribute('aria-hidden', 'true');
 if (!$('#calcBottomSheet.is-open')) {
 document.documentElement.style.overflow = '';
 document.body.style.overflow = '';
 }
 syncFabOverlayBodyClasses();
 }

 // ---------- Form submit handlers ----------
 function collectLead (form) {
 var data = {};
 ['name','mobile','city','email','role','address','pincode','area','district','state'].forEach(function (k) {
 var f = form.elements[k];
 data[k] = f ? (f.value || '').trim() : '';
 });
 return data;
 }

 /**
 * Capture the live calculator on this page (if any) as a single
 * virtual quote item. Marked with `_virtual:true` so the email
 * formatter labels it "live calc snapshot, not yet added to cart".
 */
 function snapshotLiveCalc () {
 var snap = readQuoteSnapshot();
 if (!snap) return null;
 return Object.assign({ id: uid(), _virtual: true }, snap);
 }

 /**
 * Returns the array of "quote items" representing what the lead is
 * asking for. Behaviour depends on intent:
 *
 * intent = 'export-pdf'
 * → user is in the cart sheet → use the full cart (multi-page,
 * multi-item). Falls back to live calc if cart is empty (which
 * shouldn't happen because the button is hidden, but be safe).
 *
 * intent = 'exact' (the default)
 * → user clicked "Get Exact" next to the live price → they want
 * the price for THIS configuration. Use the live calc state as
 * the primary item; append cart items afterwards as additional
 * context so the sales rep sees the whole project.
 */
 function snapshotItems (intent) {
 var cart = readCart();
 var live = snapshotLiveCalc();

 if (intent === 'export-pdf' || intent === 'book-order') {
 if (cart.length) return collapseGrillCartLines(cart).map(enrichCartItemForPrint);
 // Always return an array — a bare object breaks checkout (/api/quote → 400).
 return live ? [enrichCartItemForPrint(live)] : [];
 }

 // intent === 'exact'
 if (live && cart.length) {
 // If this exact configuration is already saved from this page, show the
 // saved rows only — otherwise stack the unsaved live config on top.
 //
 // The old check compared `productKey::area::specs`, and productKey falls
 // back to 'product' on most pages, so unrelated saved items were dropped
 // from the enquiry. Matching now requires the same source page too.
 var livePath = livePagePath();
 var alreadySaved = cart.some(function (it) {
 return cartItemPagePath(it) === livePath &&
 it.area === live.area &&
 itemExactAmount(it) === itemExactAmount(live) &&
 (it.specs || []).join('|') === (live.specs || []).join('|');
 });
 return alreadySaved ? cart : [live].concat(cart);
 }
 if (live) return [live];
 if (cart.length) return cart;
 return [];
 }

 /**
 * Build a plain-text email body listing every item the lead asked
 * about, with sizes / glass / coating / lock / mesh etc.
 *
 * Uses window.EmailSubmitter.buildStructuredPlainText when available
 * (consistent with the legacy contact forms); falls back to a hand-
 * rolled formatter so this still works if email-submitter.js fails
 * to load.
 */
 function customerQuoteDetails (it) {
 var source = it.details && it.details.length ? it.details : (it.specs || []).map(function (spec) {
 var text = String(spec || ''), colon = text.indexOf(':');
 return colon < 0 ? {label: '', value: text} :
 {label: text.slice(0, colon).trim(), value: text.slice(colon + 1).trim()};
 });
 var rows = source.filter(function (row) {
 var l = String(row.label || '').trim(), v = String(row.value || '').trim();
 if (row.internal === true || /^(?:(?:workshop|factory|glass|profile|stock)\s+)?(?:cut(?:ting)?[ -]?(?:list|plan|schedule|lengths?)|cut[ -]?sizes?|stock nesting|offcuts?)(?:\b|$)/i.test(l || v) ||
   (/^infill\s+\d/i.test(l) && /\b\d+\s*pcs?\s*[×x]/i.test(v)) ||
   /^(?:wastage cost|panel \/ base cost)$/i.test(l)) return false;
 // These fields are generated by the WoodenMax preview API, not written by the customer.
 // Explicitly manual, separately labelled customer notes survive export unchanged.
 return !it.weosWindow || row.source === 'manual' ||
 !/^(estimate notes?|drawing note|price status|indicative budget \(before gst\))$/i.test(String(row.label || '').trim());
 });
 if (it.productId === 'minimul' && it.weosWindow) {
   var seen = new Set(rows.map(function (row) { return String(row.label || '').trim().toLowerCase(); }));
   [
     {label:'Profile series',value:'MINIMUL · 14 mm centre sightline'},
     {label:'Joinery',value:'90° male–female frame and shutter joints'},
     {label:'Running rail',value:'SS304 bottom rail'},
     {label:'Seals',value:'EPDM track gasket and shutter brush seals'}
   ].forEach(function (row) { if (!seen.has(row.label.toLowerCase())) rows.push(row); });
 }
 return rows;
 }

 function quoteEmailItemRows (it) {
 var rows = [
 { label: 'Product', value: displayProductName(it) },
 { label: 'Area', value: it.area || '—' }
 ];
 customerQuoteDetails(it).forEach(function (d) {
 if (/^area$/i.test(d.label) && it.area) return;
 rows.push({ label: d.label || 'Detail', value: d.value });
 });
 if (it.category) rows.push({ label: 'Category', value: it.category });
 rows.push({ label: 'Amount', value: itemAmountLabel(it) });
 return rows;
 }

 function buildLeadEmailBody (lead, items, intent, paymentMeta) {
 var pageUrl = (typeof location !== 'undefined') ? location.href : '';
 var pageTitle = (typeof document !== 'undefined' && document.title) ? document.title : '';

 var subtotalExact = 0;
 items.forEach(function (it) {
 subtotalExact += itemExactAmount(it);
 });
 subtotalExact = Math.round(subtotalExact * 100) / 100;
 var gstExact = hasWeosWindow(items) ? Math.round(subtotalExact * 18) / 100 : Math.round(subtotalExact * 0.18);
 var pending = hasWeosPending(items);
 var grandExact = subtotalExact + gstExact;
 var freeTransport = subtotalExact >= 1500000;

 if (window.EmailSubmitter &&
 typeof window.EmailSubmitter.buildStructuredPlainText === 'function') {
 var sections = [];

 sections.push({
 title: 'Request type',
 rows: [
 { label: 'Intent', value: intent === 'order-booking'
 ? (paymentMeta && paymentMeta.payment_mode === 'mirror_full'
 ? ('Mirror order paid — ' + fmtINR(paymentMeta.paid_amount_inr || 0))
 : 'Order booking paid (₹1,000)')
 : intent === 'export-pdf'
 ? 'Quote PDF download'
 : intent === 'book-order'
 ? 'Order booking (checkout)'
 : 'Get-Exact-Price enquiry' },
 { label: 'Source page', value: pageTitle || pageUrl || '—' },
 { label: 'Page URL', value: pageUrl || '—' },
 { label: 'Items submitted', value: items.length + ' configuration' + (items.length === 1 ? '' : 's') }
 ]
 });

 var leadRows = [
 { label: 'Name', value: lead.name || '—' },
 { label: 'Mobile', value: lead.mobile || '—' },
 { label: 'City', value: lead.city || '—' }
 ];
 if (lead.address) leadRows.push({ label: 'Address', value: lead.address });
 if (lead.pincode) leadRows.push({ label: 'Pincode', value: lead.pincode });
 if (lead.area) leadRows.push({ label: 'Area', value: lead.area });
 if (lead.district || lead.state) {
 leadRows.push({ label: 'District / State', value: [lead.district, lead.state].filter(Boolean).join(', ') });
 }
 leadRows.push({ label: 'Email', value: lead.email || '—' });
 leadRows.push({ label: 'Role', value: lead.role || '—' });
 sections.push({ title: 'Lead details', rows: leadRows });

 items.forEach(function (it, idx) {
 sections.push({
 title: 'Item #' + (idx + 1) + (it._virtual ? ' (live calc snapshot, not yet added to cart)' : ''),
 rows: quoteEmailItemRows(it)
 });
 });

 sections.push({
 title: 'Totals',
 rows: [
 { label: pending ? 'Priced items subtotal' : 'Subtotal (calculator)', value: fmtINR(subtotalExact) },
 { label: 'GST @ 18% (always extra)', value: '+ ' + fmtINR(gstExact) },
 { label: 'Transportation', value: freeTransport
 ? 'at no charge (≥ ₹15 L within 1,000 km of Hyderabad)'
 : 'Extra at actuals (order < ₹15 L or > 1,000 km)' },
 { label: 'Grand total (incl. GST)', value: pending ? 'Custom items quoted separately' : fmtINR(grandExact) }
 ]
 });

 if (paymentMeta && paymentMeta.payment_id) {
 var paidLbl = paymentMeta.payment_mode === 'mirror_full'
 ? fmtINR(paymentMeta.paid_amount_inr || 0) + ' (calculator exact · pre-GST)'
 : '₹1,000 (booking fee)';
 sections.push({
 title: 'Razorpay payment',
 rows: [
 { label: 'Receipt no.', value: paymentMeta.receipt_no || '—' },
 { label: 'Paid online', value: paidLbl },
 { label: 'Payment ID', value: paymentMeta.payment_id },
 { label: 'Order ID', value: paymentMeta.order_id || '—' },
 { label: 'Balance due', value: paymentMeta.payment_mode === 'mirror_full'
 ? 'GST @ 18% extra · transit per policy below'
 : 'Payable after site assessment & final site approval (per BOQ)' }
 ]
 });
 }

 if (intent === 'order-booking') {
 sections.push({
 title: 'Order timeline (indicative)',
 rows: buildOrderTimelineRows(paymentMeta && paymentMeta.payment_mode, items)
 });
 sections.push({
 title: 'Terms · GST · Transportation · Packing',
 rows: buildOrderPolicyRows(items, subtotalExact, paymentMeta)
 });
 sections.push({
 title: 'Cancellation & refund policy',
 rows: buildRefundPolicyRows(paymentMeta && paymentMeta.payment_mode)
 });
 }

 sections.push({
 title: 'Notes',
 rows: [
 { label: 'Validity', value: '7 days from this email' },
 { label: 'Disclaimer', value: 'Indicative calculator pricing. Final BOQ after site assessment & final site approval where applicable.' }
 ]
 });

 var title = intent === 'order-booking'
 ? (paymentMeta && paymentMeta.payment_mode === 'mirror_full'
 ? ('WoodenMax — Mirror Order Paid ' + fmtINR(paymentMeta.paid_amount_inr || 0))
 : 'WoodenMax — Order Booking Paid ₹1,000')
 : intent === 'export-pdf'
 ? 'WoodenMax — Quote PDF Request'
 : 'WoodenMax — Get-Exact-Price Enquiry';

 return window.EmailSubmitter.buildStructuredPlainText(title, sections);
 }

 // Fallback if EmailSubmitter helper is unavailable
 var L = [];
 L.push('WoodenMax — ' + (intent === 'order-booking'
 ? 'Order Booking Paid ₹1,000'
 : intent === 'export-pdf' ? 'Quote PDF Request' : 'Get-Exact-Price Enquiry'));
 if (paymentMeta && paymentMeta.payment_id) {
 L.push('Payment ID: ' + paymentMeta.payment_id);
 L.push('Order ID: ' + (paymentMeta.order_id || '—'));
 }
 L.push('================================================');
 L.push('Lead: ' + (lead.name || '—') + ' · ' + (lead.mobile || '—') + ' · ' + (lead.city || '—'));
 if (lead.email) L.push('Email: ' + lead.email);
 if (lead.role) L.push('Role: ' + lead.role);
 L.push('Source: ' + (pageTitle || pageUrl || '—'));
 L.push('URL: ' + (pageUrl || '—'));
 L.push('');
 items.forEach(function (it, idx) {
 L.push('--- Item #' + (idx + 1) + ' --------------------------------');
 quoteEmailItemRows(it).forEach(function (row) {
 L.push(' ' + row.label + (row.label.length < 12 ? ' ' : '') + ': ' + row.value);
 });
 L.push('');
 });
 L.push('Subtotal (calculator) : ' + fmtINR(subtotalExact));
 L.push('GST @ 18% (extra) : + ' + fmtINR(gstExact));
 L.push('Transportation : ' + (freeTransport ? 'at no charge' : 'Extra at actuals'));
 L.push('Grand total (incl GST) : ' + fmtINR(grandExact));
 return L.join('\n');
 }

 /**
 * Submit the lead + cart snapshot via EmailSubmitter. Returns a
 * Promise that resolves whether or not the email succeeded — we
 * never want to block the PDF print on a transport failure.
 */
 var quoteEmailLoader = null;

 function ensureQuoteEmailSubmitter () {
 if (window.EmailSubmitter && typeof window.EmailSubmitter.submit === 'function') return Promise.resolve(true);
 if (quoteEmailLoader) return quoteEmailLoader;
 quoteEmailLoader = new Promise(function (resolve) {
 var script = document.createElement('script');
 script.src = jsPathPrefix() + 'email-submitter.js';
 var settled = false;
 function finish (ready) {
 if (settled) return;
 settled = true;
 clearTimeout(timer);
 if (!ready) script.remove();
 resolve(ready);
 }
 var timer = setTimeout(function () { finish(false); }, 7000);
 script.onload = function () { finish(!!(window.EmailSubmitter && typeof window.EmailSubmitter.submit === 'function')); };
 script.onerror = function () { finish(false); };
 document.head.appendChild(script);
 }).then(function (ready) {
 if (!ready) quoteEmailLoader = null;
 return ready;
 });
 return quoteEmailLoader;
 }

 function sendLeadEmail (lead, items, intent, paymentMeta) {
 return ensureQuoteEmailSubmitter().then(function (ready) {
 if (!ready) return { ok: false, reason: 'Email service could not load' };
 return sendLeadEmailReady(lead, items, intent, paymentMeta);
 });
 }

 function estimateCalculatorSource (items) {
 var matches = items.filter(function (it) { return !!it.weosWindow; }).length;
 return matches === 0 ? 'legacy' : matches === items.length ? 'weos' : 'mixed';
 }

 function sendLeadEmailReady (lead, items, intent, paymentMeta) {
 return new Promise(function (resolve) {
 if (!window.EmailSubmitter || typeof window.EmailSubmitter.submit !== 'function') {
 resolve({ ok: false, reason: 'EmailSubmitter unavailable' });
 return;
 }
 if (!items || !items.length) {
 resolve({ ok: false, reason: 'No items to quote' });
 return;
 }

 var subject = intent === 'order-booking'
 ? (paymentMeta && paymentMeta.payment_mode === 'mirror_full'
 ? ('MIRROR ORDER PAID · ' + fmtINR(paymentMeta.paid_amount_inr || 0) + ' · ' + (lead.name || 'Lead') + ' · ' + (lead.mobile || '—'))
 : ('ORDER BOOKED · ₹1,000 paid · ' + (lead.name || 'Lead') + ' · ' + (lead.mobile || '—')))
 : intent === 'export-pdf'
 ? 'New Quote PDF Request · ' + (lead.name || 'Lead') + ' · ' + (lead.city || '—')
 : 'Get-Exact-Price Enquiry · ' + (lead.name || 'Lead') + ' · ' + (lead.city || '—');

 var body = buildLeadEmailBody(lead, items, intent, paymentMeta);
 if (intent === 'export-pdf' && paymentMeta && paymentMeta.estimateNumber) {
 subject = 'Estimate ' + paymentMeta.estimateNumber + ' · ' + (lead.name || 'Lead');
 body = 'Estimate number: ' + paymentMeta.estimateNumber + '\n' + body;
 }
 var requestToken = {};

 window.EmailSubmitter.submit({
 subject: subject,
 message: body,
 userDetails: {
 name: lead.name || '',
 email: lead.email || '',
 city: lead.city || '',
 mobile: lead.mobile || '',
 address: lead.address || '',
 pincode: lead.pincode || '',
 area: lead.area || '',
 district: lead.district || '',
 state: lead.state || ''
 },
 ccEmail: leadCcEmail(lead),
 onSuccess: function () {
 try {
 if (intent === 'exact' && typeof window.trackMobileLeadSubmit === 'function') {
 window.trackMobileLeadSubmit(intent, items.length, requestToken, estimateCalculatorSource(items));
 }
 } catch (e) { /* optional */ }
 resolve({ ok: true });
 },
 onError: function (err) { resolve({ ok: false, reason: (err && err.message) || 'Submit failed' }); }
 });

 // A slow transport must not hang the UI, but 4s used to report a
 // perfectly good send as "failed" and scare the customer. Wait long
 // enough to know the answer, and say "still sending" rather than
 // "failed" if it really is slow.
 setTimeout(function () { resolve({ ok: false, reason: 'pending' }); }, 20000);
 });
 }

 /**
 * Show a tiny non-blocking toast in the corner. Used to confirm
 * that the BOQ email actually went out (or didn't).
 */
 function showToast (kind, html) {
 var id = 'wmCalcToast';
 var prev = document.getElementById(id);
 if (prev) prev.remove();

 var t = document.createElement('div');
 t.id = id;
 t.setAttribute('role', 'status');
 t.setAttribute('aria-live', 'polite');
 t.style.cssText = [
 'position:fixed', 'left:50%', 'top:24px', 'transform:translateX(-50%)',
 'z-index:10001', 'max-width:92vw',
 'background:' + (kind === 'success' ? '#065F46' : kind === 'warn' ? '#9A3412' : '#0F172A'),
 'color:#fff', 'padding:11px 16px', 'border-radius:10px',
 'box-shadow:0 10px 32px rgba(0,0,0,.28)',
 'font:600 13px/1.4 -apple-system,Segoe UI,Roboto,sans-serif',
 'display:flex', 'gap:10px', 'align-items:center',
 'opacity:0', 'transition:opacity .25s ease'
 ].join(';');
 t.innerHTML =
 (kind === 'success'
 ? '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 12 2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>'
 : '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>') +
 '<div>' + html + '</div>';
 document.body.appendChild(t);
 requestAnimationFrame(function () { t.style.opacity = '1'; });
 setTimeout(function () { t.style.opacity = '0'; setTimeout(function(){ t.remove(); }, 300); }, 4200);
 }

 function showExactPriceInline (lead) {
 var calc = getCalcContainer();
 if (!calc) return;
 var price = readPrice();
 if (!price) return;

 var exact = readExactInr($('#calc-result-total'));
 if (!exact) {
 var rowSnaps = readAllRowSnapshots();
 if (rowSnaps.length) {
 exact = 0;
 rowSnaps.forEach(function (s) { exact += s.exactAmount; });
 }
 }
 if (!exact) {
 var range = parsePriceRange(price);
 exact = Math.round((range.min + range.max) / 2);
 }

 var existing = $('#calcExactBlock');
 if (existing) existing.remove();

 var block = document.createElement('div');
 block.id = 'calcExactBlock';
 block.style.cssText = [
 'margin: 1.5rem 0',
 'padding: 1.25rem 1.5rem',
 'background: linear-gradient(135deg, #ECFDF5 0%, #DBEAFE 100%)',
 'border: 1px solid #10B981',
 'border-radius: 12px',
 'box-shadow: 0 4px 14px -6px rgba(16, 185, 129, 0.35)'
 ].join(';');
 block.innerHTML =
 '<div style="font-size: 0.75rem; font-weight: 700; color: #047857; letter-spacing: 0.6px; text-transform: uppercase;">Exact Price for ' + escapeHtml(lead.name || 'You') + '</div>' +
 '<div style="font-size: 1.7rem; font-weight: 800; color: #0F172A; margin: 0.35rem 0;">' + fmtINR(exact) + '</div>' +
 '<p style="margin: 0; font-size: 0.85rem; color: #475569;">A WoodenMax specialist will reach you on <strong>' + escapeHtml(lead.mobile) + '</strong> within 2 working hours to discuss a project assessment and final site approval. GST extra.</p>';

 // Insert after the price display so it visually replaces it.
 var priceDisplay = calc.querySelector('.calc-price-display');
 if (priceDisplay && priceDisplay.parentNode) {
 priceDisplay.parentNode.insertBefore(block, priceDisplay.nextSibling);
 } else {
 calc.appendChild(block);
 }
 setTimeout(function () {
 block.scrollIntoView({ behavior: 'smooth', block: 'center' });
 }, 220);
 }

 // ---------- Indian number → words (₹) ----------
 function numToIndianWords (num) {
 num = Math.round(Number(num) || 0);
 if (num === 0) return 'Zero Rupees Only';
 var a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
 'Seventeen', 'Eighteen', 'Nineteen'];
 var b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
 function under1000 (n) {
 if (n === 0) return '';
 if (n < 20) return a[n];
 if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? ' ' + a[n % 10] : '');
 return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + under1000(n % 100) : '');
 }
 var parts = [];
 var crore = Math.floor(num / 10000000); num %= 10000000;
 var lakh = Math.floor(num / 100000); num %= 100000;
 var thousand= Math.floor(num / 1000); num %= 1000;
 var hundred = num;
 if (crore) parts.push(under1000(crore) + ' Crore');
 if (lakh) parts.push(under1000(lakh) + ' Lakh');
 if (thousand) parts.push(under1000(thousand) + ' Thousand');
 if (hundred) parts.push(under1000(hundred));
 return parts.join(' ') + ' Rupees Only';
 }

 var quotePdfAssets;

 function loadQuotePdfAssets () {
 if (window.PDFLib && window.AlluKraftQuotePdf) return Promise.resolve();
 if (!quotePdfAssets) {
 var version = '20261212-mixed-r3';
 quotePdfAssets = Promise.all(['vendor/pdf-lib-1.17.1.min.js', 'allukraft-quote-pdf.js'].map(function (path) {
 return new Promise(function (resolve, reject) {
 var script = document.createElement('script');
 script.src = jsPathPrefix() + path + '?v=' + (path === 'allukraft-quote-pdf.js' ? '20261218-pending-specs' : version);
 var timer = setTimeout(function () {
 script.remove();
 reject(new Error('PDF module load timeout'));
 }, 12000);
 script.onload = function () { clearTimeout(timer); resolve(); };
 script.onerror = function () { clearTimeout(timer); script.remove(); reject(new Error('PDF module load failed')); };
 document.head.appendChild(script);
 });
 })).then(function () {
 if (!window.PDFLib || !window.AlluKraftQuotePdf) throw new Error('PDF module missing');
 }).catch(function (err) {
 quotePdfAssets = null;
 throw err;
 });
 }
 return quotePdfAssets;
 }

 function openQuoteDownload (result, onDownload, offerCopy) {
 var pdfBlob = new Blob([result.bytes], { type: 'application/pdf' });
 var url = URL.createObjectURL(pdfBlob);
 var dialog = document.createElement('dialog');
 dialog.id = 'wmPdfReady';
 dialog.setAttribute('aria-labelledby', 'wmPdfReadyTitle');
 dialog.setAttribute('aria-describedby', 'wmPdfReadyDescription');
 // Own the centering and spacing; page-level dialog and h2 styles must not move this modal.
 dialog.style.cssText = 'position:fixed;inset:0;margin:auto;box-sizing:border-box;width:calc(100% - 32px);' +
 'min-width:0;max-width:336px;height:max-content;max-height:calc(100% - 32px);padding:15px;' +
 'border:1px solid #dbe3ed;border-radius:14px;color:#13243a;background:#fff;text-align:left;z-index:10002;' +
 'overflow:auto;box-shadow:0 16px 48px rgba(15,35,58,.2);font:normal 14px/1.35 system-ui,-apple-system,sans-serif;';
 dialog.innerHTML = '<style>#wmPdfReady::backdrop{background:rgba(15,35,58,.32)}' +
 '#wmPdfReady :is(a,button):focus-visible{outline:2px solid #1362aa;outline-offset:2px}' +
 '#wmPdfReady [data-pdf-download]:hover{background:#214568!important}' +
 '#wmPdfReady [data-close-pdf]:hover{background:#eaf1f7!important}</style>' +
 '<div style="display:grid;grid-template-columns:36px minmax(0,1fr) 36px;gap:10px;align-items:start;">' +
 '<span aria-hidden="true" style="display:grid;place-items:center;width:36px;height:36px;border-radius:8px;background:#ebf2fb;color:#174c79;">' +
 '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z M14 3v5h4 M9 15l2 2 4-5"/></svg></span>' +
 '<div><h2 id="wmPdfReadyTitle" style="margin:0 0 3px;color:#13243a;font:700 16px/1.25 system-ui,-apple-system,sans-serif;">Your quote is ready</h2>' +
 '<p id="wmPdfReadyDescription" style="margin:0;color:#4b5c70;font:400 13px/1.35 system-ui,-apple-system,sans-serif;">AlluKraft™ quotation · A4 PDF</p></div>' +
 '<button type="button" data-close-pdf aria-label="Close" style="display:grid;place-items:center;width:36px;height:36px;padding:0;border:0;border-radius:7px;background:#f3f6fa;color:#314359;cursor:pointer;">' +
 '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>' +
 '<a data-pdf-download style="display:flex;justify-content:center;align-items:center;gap:8px;box-sizing:border-box;min-height:42px;margin-top:13px;padding:8px 12px;' +
 'background:#152d49;border-radius:8px;color:#fff;text-decoration:none;font:700 14px/1.2 system-ui,-apple-system,sans-serif;">' +
 '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4"/></svg>Save PDF</a>';
 var anchor = dialog.querySelector('[data-pdf-download]');
 anchor.href = url;
 anchor.download = result.filename;
 // Safari can open the PDF viewer instead of saving to Downloads.
 anchor.target = '_blank';
 anchor.rel = 'noopener';
 // Count the visitor choosing Save PDF, not our popup or email side effect.
 anchor.addEventListener('click', onDownload, {once:true});
 if (offerCopy) {
 var copyNote = document.createElement('p');
 copyNote.style.cssText = 'margin:.65rem 0 0;color:#4b5c70;';
 copyNote.textContent = 'Keep this PDF and send the same file to WoodenMax (info@woodenmax.com) for the site visit.';
 var sharePayload = null;
 try {
 if (typeof File === 'function' && navigator.share && navigator.canShare) {
 var candidate = {files:[new File([pdfBlob],result.filename,{type:'application/pdf'})]};
 if (navigator.canShare(candidate)) sharePayload = candidate;
 }
 } catch (_) { /* The original PDF can still be saved and attached manually. */ }
 if (sharePayload) {
 var shareButton = document.createElement('button');
 shareButton.type = 'button'; shareButton.textContent = 'Share same PDF';
 shareButton.style.cssText = 'width:100%;min-height:42px;margin-top:8px;border:1px solid #a39278;border-radius:8px;background:#f3f0e9;color:#1c1817;font:700 14px system-ui;';
 shareButton.addEventListener('click',function () {
 navigator.share(sharePayload).catch(function (error) {
 if (error.name !== 'AbortError') copyNote.textContent = 'Save this PDF and attach the same file to your email or WhatsApp message.';
 });
 });
 dialog.appendChild(shareButton);
 }
 dialog.appendChild(copyNote);
 }
 function release () {
 dialog.remove();
 setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
 }
 dialog.addEventListener('close', release, {once:true});
 dialog.querySelector('[data-close-pdf]').addEventListener('click', function () {
 if (typeof dialog.close === 'function' && dialog.open) dialog.close();
 else release();
 });
 document.body.appendChild(dialog);
 if (typeof dialog.showModal === 'function') dialog.showModal();
 else {
 dialog.setAttribute('open', '');
 dialog.setAttribute('role', 'dialog');
 }
 anchor.focus({preventScroll:true});
 }

 function downloadProjectQuote (lead, items, submit, downloadOnly) {
 if (!items.length) {
 if (submit) submit.classList.remove('is-loading');
 showToast('warn', '<strong>Estimate is empty.</strong> Save calculator configurations first, then download PDF.');
 return;
 }
 var now = new Date();
 var indiaDate = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',day:'2-digit',month:'2-digit',year:'numeric'})
 .format(now).split('/').reverse().join('');
 var randomId = Array.from(window.crypto.getRandomValues(new Uint8Array(5)), function (b) {
 return b.toString(16).padStart(2, '0');
 }).join('').toUpperCase();
 var total = cartGrandTotal(items).exact;
 var request = {
 customer: lead,
 estimateOnly: windowEstimateCart(items),
 number: 'WMX/' + indiaDate + '/' + randomId,
 date: now,
 lines: items.map(function (it) {
 var details = estimatePublicDetails(it);
 var opening = estimateOpeningMm(it);
 if (it.telescopicEstimate) details = details.filter(function (d) { return !/^(opening|quantity)$/i.test(d.label); });
 return {
 name: displayProductName(it), category: it.category, area: it.area,
 qty: cartItemQtyLabel(it), details: details,
 openingWidthMm: opening && opening.width,
 openingHeightMm: opening && opening.height,
 amount: itemExactAmount(it),
 estimateAmount: isExplicitPricePending(it) ? 0 : (it.gateEstimate || it.telescopicEstimate) ? itemExactAmount(it) : itemIndicativeAmount(it),
 serviceScope: it.weosWindow && it.weosWindow.serviceScope,
 telescopicDeliveryOnly: it.telescopicEstimate?.selection?.serviceArea === 'outside_telangana',
 telescopic: !!it.telescopicEstimate,
 localQuote: localWindowAmount(it),
 pricePending: isExplicitPricePending(it),
 pending: isExplicitPricePending(it) || !!it.telescopicEstimate || !!(it.weosWindow && it.weosWindow.basis === 'pending'),
 drawing: safeGrillDrawing(it.grillDrawing) || (it.foldingEstimate ? it.foldingEstimate.drawing : it.telescopicEstimate ? it.telescopicEstimate.drawing : it.gateEstimate ? it.gateEstimate.drawing : it.weosWindow && it.weosWindow.drawing),
 referencePhoto: it.gateEstimate && it.gateEstimate.photo,
 isGate: !!it.gateEstimate, isFolding: !!it.foldingEstimate
 };
 })
 };
 if (submit) submit.disabled = true;
 loadQuotePdfAssets().then(function () {
 return window.AlluKraftQuotePdf.create(request, window.PDFLib);
 }).then(function (result) {
 closeForm();
 closeSheet();
 openQuoteDownload(result, function () {
 try {
 if (typeof window.trackEstimatePdfDownload === 'function') {
 var gates = items.filter(function (item) { return !!item.gateEstimate; }).length;
 var gateSource = gates === items.length ? 'iron_works' : gates ? 'mixed' : estimateCalculatorSource(items);
 var gatePage = /^\/products\/iron-gates\/([a-z0-9-]+)\/?$/.exec(location.pathname);
 var gateContext = gates ? {
   iron_item_count: gates,
   ...(gatePage ? {product_id: gatePage[1]} : {}),
   calculator_surface: window.parent !== window && new URLSearchParams(location.search).get('wm_source') === 'calculator_hub' ? 'calculator_hub' : 'product_page'
 } : undefined;
 window.trackEstimatePdfDownload(items.length, total, gateSource, gateContext);
 }
 } catch (eTrack) { /* optional */ }
 }, request.estimateOnly);
 if (downloadOnly || hasGateEstimate(items) || hasTelescopicEstimate(items)) return;
 // Keep the historical lead notification independent of the customer's PDF.
 sendLeadEmail(lead, items, 'export-pdf', request.estimateOnly ? {estimateNumber:request.number} : undefined).then(function (result) {
 if (!result || (!result.ok && result.reason !== 'pending')) {
 showToast('warn', 'Your PDF is ready. The email notification could not be sent.');
 }
 }).catch(function () {
 showToast('warn', 'Your PDF is ready. The email notification could not be sent.');
 });
 }).catch(function () {
 showToast('warn', 'Could not create the PDF. Your estimate is unchanged; please try again.');
 }).finally(function () {
 if (submit) {
 submit.disabled = false;
 submit.classList.remove('is-loading');
 }
 });
 }

 function pdfAssetUrl (relPath) {
 var abs = '/' + String(relPath || '').replace(/^\/+/, '');
 try {
 if (/^https?:$/i.test(location.protocol) && location.href) {
 return new URL(abs, location.origin).href;
 }
 } catch (e) {}
 return abs;
 }

 /** Original full-colour WoodenMax logo — reliable in print iframe on mobile */
 function brandLogoUrl () {
 var resolved = pdfAssetUrl('images/woodenmax-logo.webp');
 if (/^https?:\/\//i.test(resolved)) return resolved;
 try {
 var origin = (location.origin || '').replace(/\/$/, '');
 if (origin && origin !== 'null') return origin + '/images/woodenmax-logo.webp';
 } catch (e) { /* ignore */ }
 return 'https://woodenmax.in/images/woodenmax-logo.webp';
 }

 var _wmPrintFrame = null;

 var WM_RECEIPT_INLINE_PRINT_CSS =
 '@page{size:A4 portrait;margin:12mm 15mm 14mm 15mm}' +
 'html,body{margin:0!important;padding:0!important;width:100%!important;background:#fff;color:#0f172a;font:400 10pt/1.45 -apple-system,Segoe UI,Roboto,sans-serif}' +
 '#wmPaymentReceiptStage,#calcPrintStage{display:block!important;position:static!important;width:100%!important;max-width:100%!important;height:auto!important;overflow:visible!important}' +
 '.pdf-doc,.wm-receipt-doc{width:100%!important;max-width:100%!important;box-sizing:border-box;padding:0!important}' +
 '.pdf-header,.pdf-parties,.pdf-foot,.pdf-table{width:100%!important;max-width:100%!important;box-sizing:border-box}' +
 '.pdf-table{table-layout:fixed}' +
 '.pdf-brand-logo,.pdf-foot-logo{filter:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact;object-fit:contain}' +
 '.pdf-brand-mark{width:auto!important;min-width:52pt;height:auto!important;max-height:40pt;border:none;background:transparent;box-shadow:none}' +
 '.pdf-foot-logo{display:block;max-height:28pt;width:auto;margin:0 0 6pt}' +
 '.pdf-header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1pt solid #0f172a;padding-bottom:8pt;margin-bottom:10pt}' +
 '.pdf-brand-text strong{font-size:14pt}' +
 '.pdf-meta-block .row{display:flex;justify-content:space-between;gap:12pt;font-size:9pt;margin:2pt 0}' +
 '.pdf-meta-block .label{color:#64748b}' +
 '.pdf-spec-mini{width:100%;border-collapse:collapse;margin:8pt 0;font-size:9pt}' +
 '.pdf-spec-mini th,.pdf-spec-mini td{border:0.5pt solid #cbd5e1;padding:5pt 6pt;text-align:left}' +
 '.pdf-spec-mini th{background:#f1f5f9}' +
 '.pdf-spec-mini .is-numeric{text-align:right;white-space:nowrap}' +
 '.wm-receipt-timeline{margin:6pt 0 10pt;padding-left:14pt;font-size:9pt}' +
 '.cart-foot-note{margin-top:12pt;font-size:8pt;color:#64748b}' +
 'h3{font-size:10pt;margin:10pt 0 4pt}';

 function printHtmlInIframe (opts) {
 opts = opts || {};
 var title = opts.title || 'WoodenMax';
 var containerId = opts.containerId || 'wmPrintDoc';
 var containerClass = opts.containerClass || '';
 var innerHtml = opts.innerHtml || '';
 var allowPagePrintFallback = opts.allowPagePrintFallback !== false;
 if (!innerHtml.trim()) {
 if (allowPagePrintFallback) window.print();
 return;
 }

 if (_wmPrintFrame && _wmPrintFrame.parentNode) {
 _wmPrintFrame.parentNode.removeChild(_wmPrintFrame);
 }

 var iframe = document.createElement('iframe');
 iframe.setAttribute('title', title);
 iframe.setAttribute('aria-hidden', 'true');
 iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none;';
 _wmPrintFrame = iframe;

 var cssHref = pdfAssetUrl('css/calculator-mobile-ux.css');
 var docHtml =
 '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">' +
 '<title>' + escapeHtml(title) + '</title>' +
 '<link rel="stylesheet" href="' + cssHref.replace(/"/g, '%22') + '">' +
 '<style>' + WM_RECEIPT_INLINE_PRINT_CSS + (opts.extraStyle || '') + '</style>' +
 '</head><body>' +
 '<div id="' + escapeHtml(containerId) + '" class="' + escapeHtml(containerClass) + '">' + innerHtml + '</div>' +
 '</body></html>';

 function openReceiptWindowFallback () {
 try {
 var w = window.open('', '_blank', 'noopener,noreferrer,width=900,height=1100');
 if (!w) {
 showToast('warn', 'Allow pop-ups to view your <strong>order confirmation</strong>, then use Print → Save as PDF.');
 return;
 }
 w.document.open();
 w.document.write(docHtml);
 w.document.close();
 setTimeout(function () {
 try { w.focus(); w.print(); } catch (e2) { /* user can print manually */ }
 }, 400);
 } catch (e3) {
 showToast('warn', 'Could not open order confirmation print view. Call <strong>+91 78953 28080</strong>.');
 }
 }

 document.body.appendChild(iframe);

 var iwin = iframe.contentWindow;
 var idoc = iwin.document;
 idoc.open();
 idoc.write(docHtml);
 idoc.close();

 var printed = false;
 function runPrint () {
 if (printed) return;
 printed = true;
 try {
 iwin.focus();
 var cleanup = function () {
 iwin.removeEventListener('afterprint', cleanup);
 try {
 if (typeof window.trackEstimatePrint === 'function') {
 window.trackEstimatePrint(opts.trackKind || 'quote_pdf', opts.itemCount || 0, opts.totalInr || 0);
 }
 } catch (eTr) { /* optional */ }
 setTimeout(function () {
 if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
 _wmPrintFrame = null;
 }, 200);
 };
 iwin.addEventListener('afterprint', cleanup);
 iwin.print();
 } catch (err) {
 if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
 _wmPrintFrame = null;
 // Product-page window.print() produces SEO-titled PDFs — avoid for receipts.
 if (allowPagePrintFallback) window.print();
 else openReceiptWindowFallback();
 }
 }

 function waitForImages (then) {
 var imgs = idoc.images;
 if (!imgs || !imgs.length) {
 then();
 return;
 }
 var pending = imgs.length;
 var done = false;
 function tick () {
 if (done) return;
 pending -= 1;
 if (pending <= 0) {
 done = true;
 setTimeout(then, 60);
 }
 }
 Array.prototype.forEach.call(imgs, function (img) {
 if (img.complete && img.naturalWidth > 0) tick();
 else {
 img.addEventListener('load', tick);
 img.addEventListener('error', tick);
 }
 });
 setTimeout(function () {
 if (!done) {
 done = true;
 then();
 }
 }, 2500);
 }

 function waitForCss (then) {
 var links = idoc.querySelectorAll('link[rel="stylesheet"]');
 if (!links.length) {
 waitForImages(then);
 return;
 }
 var left = links.length;
 var finished = false;
 function tick () {
 if (finished) return;
 left -= 1;
 if (left <= 0) {
 finished = true;
 setTimeout(function () { waitForImages(then); }, 80);
 }
 }
 Array.prototype.forEach.call(links, function (link) {
 if (link.sheet) tick();
 else {
 link.addEventListener('load', tick);
 link.addEventListener('error', tick);
 }
 });
 setTimeout(function () {
 if (!finished) {
 finished = true;
 waitForImages(then);
 }
 }, 1200);
 }

 iframe.onload = function () { waitForCss(runPrint); };
 setTimeout(function () { waitForCss(runPrint); }, 50);
 }

 function jsPathPrefix () {
 var s = document.querySelector('script[src*="calculator-mobile-ux.js"]');
 if (s && s.src) {
 return s.src.replace(/calculator-mobile-ux\.js(?:\?.*)?$/i, '');
 }
 return '/js/';
 }

 /** Bump whenever checkout contract changes (quote-before-pay, custom ₹1, …). */
 var CHECKOUT_SCRIPT_V = '20260729e';

 function ensureRazorpayModule () {
 return new Promise(function (resolve, reject) {
 // site-footer used to inject an ancient razorpay-checkout.js?v=20260612 which
 // skipped /api/quote and triggered Worker QUOTE_REQUIRED. Always prefer the
 // versioned checkout that saves the estimate first.
 if (window.WoodenMaxRazorpay &&
 window.WoodenMaxRazorpay.SCRIPT_VERSION === CHECKOUT_SCRIPT_V &&
 typeof window.WoodenMaxRazorpay.startCheckout === 'function') {
 resolve();
 return;
 }
 var existing = document.querySelector('script[src*="razorpay-checkout.js"][data-wm-checkout="' + CHECKOUT_SCRIPT_V + '"]');
 if (!existing) {
 var tag = document.createElement('script');
 tag.src = jsPathPrefix() + 'razorpay-checkout.js?v=' + CHECKOUT_SCRIPT_V;
 tag.defer = true;
 tag.setAttribute('data-wm-checkout', CHECKOUT_SCRIPT_V);
 tag.onload = tag.onerror = function () {
 if (window.WoodenMaxRazorpay && typeof window.WoodenMaxRazorpay.startCheckout === 'function') resolve();
 else reject(new Error('Payment script could not load'));
 };
 document.body.appendChild(tag);
 return;
 }
 var tries = 0;
 var wait = setInterval(function () {
 tries += 1;
 if (window.WoodenMaxRazorpay &&
 window.WoodenMaxRazorpay.SCRIPT_VERSION === CHECKOUT_SCRIPT_V) {
 clearInterval(wait);
 resolve();
 } else if (tries > 100) {
 clearInterval(wait);
 reject(new Error('Payment module timeout'));
 }
 }, 50);
 });
 }

 function handleBookOrderPayment (lead, items, submit) {
 if (submit) submit.disabled = true;
 ensureRazorpayModule().then(function () {
 runBookOrderPayment(lead, items, submit);
 }).catch(function () {
 if (submit) { submit.disabled = false; submit.classList.remove('is-loading'); }
 showToast('warn', 'Payment module not loaded. Refresh the page (Ctrl+F5) or call <strong>+91 78953 28080</strong>.');
 });
 }

 function resetPaySubmitButton (submit, payChoice, customAmountInr) {
 if (!submit) return;
 submit.disabled = false;
 submit.classList.remove('is-loading');
 try {
 syncBookOrderFormUi($('#calcFormModal')?._wmSelectedItems || []);
 } catch (e) {
 var label = submit.querySelector('.calc-form-submit-label');
 if (label) label.textContent = 'Try payment again';
 }
 }

 function runBookOrderPayment (lead, items, submit) {
 if (!window.WoodenMaxRazorpay || typeof window.WoodenMaxRazorpay.startBookingCheckout !== 'function') {
 resetPaySubmitButton(submit);
 showToast('warn', 'Payment module not loaded. Refresh the page (Ctrl+F5) or call <strong>+91 78953 28080</strong>.');
 return;
 }

 var checkoutFn = window.WoodenMaxRazorpay.startCheckout;
 var payChoice = fullPaymentMode(items);
 var customAmountInr = 0;
 var planForSelection = getCartPaymentPlan(items, payChoice);
 if (typeof checkoutFn !== 'function' || !planForSelection.mode) {
 if (submit) { submit.disabled = false; submit.classList.remove('is-loading'); }
 showToast('warn', 'Could not verify the full payment amount. No payment was started.');
 return;
 }

 checkoutFn({
 lead: lead,
 items: items,
 payChoice: payChoice,
 customAmountInr: customAmountInr,
 onStatus: function (_phase, msg) {
 var label = submit && submit.querySelector('.calc-form-submit-label');
 if (label && msg) label.textContent = msg;
 }
 }).then(function (result) {
 var plan = result.plan || getCartPaymentPlan(items, payChoice, customAmountInr);
 var verified = result.verified || {};
 var paymentId = (result.payment && result.payment.razorpay_payment_id) || verified.payment_id;

 resetPaySubmitButton(submit, payChoice, customAmountInr);
 closeForm();
 closeSheet();

 // The server has already recorded the order, rendered the PDF and queued
 // both emails by the time verify-payment returns, so the browser only
 // has to hand the customer their copy.
 if (verified.order_no) {
 var paidMsg = plan.mode === 'mirror_full' || plan.mode === 'order_full'
 ? ('<strong>Order confirmed.</strong> ' + fmtINR(plan.amountInr) + ' received. ')
 : plan.mode === 'custom'
 ? ('<strong>Payment received.</strong> ' + fmtINR(plan.amountInr) + ' received. ')
 : ('<strong>Order confirmed.</strong> ₹1,000 received. Balance after site size check. ');
 showToast(
 'success',
 paidMsg + 'Order <strong>' + escapeHtml(verified.order_no) + '</strong>.'
 );
 var paymentMetaOk = {
 payment_id: paymentId,
 order_id: result.payment && result.payment.razorpay_order_id,
 payment_mode: plan.mode,
 paid_amount_inr: plan.amountInr,
 paid_amount_paise: plan.amountPaise,
 receipt_no: verified.order_no || makeReceiptNumber()
 };
 return window.WoodenMaxRazorpay.downloadOrderPdf(verified.order_no).then(function (ok) {
 if (ok) {
 showToast(
 'success',
 'Order <strong>' + escapeHtml(verified.order_no) + '</strong> PDF downloaded' +
 (lead.email ? ' and emailed to <strong>' + escapeHtml(lead.email) + '</strong>' : '') + '.'
 );
 return;
 }
 // Server PDF failed (Browser Rendering) — still give the customer a printable sheet.
 printPaymentReceipt(lead, items, paymentMetaOk);
 showToast(
 'warn',
 'Payment received (order <strong>' + escapeHtml(verified.order_no) + '</strong>). ' +
 'Server PDF is delayed — a printable receipt has opened. Use <strong>Save as PDF</strong>. ' +
 'Email may follow shortly. Help: <strong>+91 78953 28080</strong>.'
 );
 });
 }

 // No server-side order (older cached script or a quote that failed to
 // save). Fall back to the client receipt so a paid customer still leaves
 // with proof of payment.
 var paymentMeta = {
 payment_id: paymentId,
 order_id: result.payment && result.payment.razorpay_order_id,
 payment_mode: plan.mode,
 paid_amount_inr: plan.amountInr,
 paid_amount_paise: plan.amountPaise,
 receipt_no: makeReceiptNumber()
 };
 printPaymentReceipt(lead, items, paymentMeta);
 showToast(
 'success',
 '<strong>Payment received.</strong> Receipt opened — please save it. ' +
 'Payment ID: <strong>' + escapeHtml(paymentMeta.payment_id || '—') + '</strong>. ' +
 'Call <strong>+91 78953 28080</strong> if you do not receive your order PDF by email.'
 );
 return sendLeadEmail(lead, items, 'order-booking', paymentMeta);
 }).catch(function (err) {
 resetPaySubmitButton(submit, payChoice, customAmountInr);
 var msg = (err && err.message) ? err.message : 'Payment could not be completed';
 if (window.WoodenMaxRazorpay && window.WoodenMaxRazorpay.formatPaymentError) {
 msg = window.WoodenMaxRazorpay.formatPaymentError(err || msg);
 }
 if (/cancel/i.test(msg)) {
 showToast('warn', 'Payment cancelled. You can try again when ready.');
 } else if (/<(strong|br|code|a)\b/i.test(msg)) {
 showToast('warn', msg);
 } else {
 showToast('warn', escapeHtml(msg) + ' — call <strong>+91 78953 28080</strong> if the amount was debited.');
 }
 });
 }

 function handleFormSubmit (e) {
 e.preventDefault();
 var form = e.target;
 if (form._wmExactPending || $('#calcFormSubmit')?.disabled || !form.reportValidity()) return;

 var lead = collectLead(form);
 writeLead(lead);

 var modal = $('#calcFormModal');
 var intent = modal ? modal.getAttribute('data-intent') : 'exact';
 var submit = $('#calcFormSubmit');
 if (submit) submit.classList.add('is-loading');

 var items = modal?._wmSelectedItems || snapshotItems(intent);

 if (intent === 'book-order') {
 if (hasGateEstimate(items) || hasTelescopicEstimate(items)) {
 if (submit) submit.classList.remove('is-loading');
 showToast('warn', 'These estimates need final measurements and order confirmation before payment.');
 return;
 }
 if (!items.length) {
 if (submit) submit.classList.remove('is-loading');
 showToast('warn', '<strong>Estimate is empty.</strong> Save configurations from the calculator, then book order.');
 return;
 }
 handleBookOrderPayment(lead, items, submit);
 return;
 }

 if (intent === 'export-pdf') {
 downloadProjectQuote(lead, items, submit);
 return;
 }

 form._wmExactPending = true;
 if (submit) submit.disabled = true;
 sendLeadEmail(lead, items, intent).catch(function () {
 return {ok:false, reason:'Submit failed'};
 }).then(function (result) {
 form._wmExactPending = false;
 if (submit) { submit.disabled = false; submit.classList.remove('is-loading'); }
 closeForm();
 showExactPriceInline(lead);

 if (result && result.ok) {
 showToast(
 'success',
 'Quote details emailed to <strong>info@woodenmax.com</strong>' +
 (lead.email ? ' with a copy to <strong>' + escapeHtml(lead.email) + '</strong>' : '') +
 '. Our team will reach you on <strong>' + escapeHtml(lead.mobile || '—') + '</strong> within 2 working hours.'
 );
 } else if (result && result.reason === 'pending') {
 showToast(
 'info',
 'Your quote is still being sent — it usually lands within a minute. ' +
 'Nothing more to do; we will call you on <strong>' + escapeHtml(lead.mobile || '—') + '</strong>.'
 );
 } else {
 var reason = (result && result.reason) ? result.reason : 'unknown';
 showToast(
 'warn',
 'Network hiccup — we saved your quote locally but couldn\'t email it (' + escapeHtml(reason) + '). ' +
 'Please WhatsApp / call <strong>+91 78953 28080</strong> with screenshot, we\'ll match the price.'
 );
 }
 });
 }

 // ---------- Add-to-Cart button feedback ----------
 function flashAddedFeedback (btn, count) {
 if (!btn) return;
 var label = btn.querySelector('span');
 var orig = label ? label.textContent : '';
 btn.classList.add('is-success');
 if (label) {
 label.textContent = (count && count > 1)
 ? ('✓ ' + count + ' added')
 : '✓ Saved';
 }
 setTimeout(function () {
 btn.classList.remove('is-success');
 if (label) label.textContent = orig;
 }, 1500);
 }

 function buildCartShareText (cart) {
 var lead = readLead() || { name: 'Customer', mobile: '', city: '' };
 var lines = [
 'WoodenMax — Quote Summary',
 'Quote for: ' + (lead.name || 'Customer') + (lead.city ? ' · ' + lead.city : ''),
 ''
 ];
 cart.forEach(function (it, i) {
 lines.push(inquiryLineText(it, i), '');
 });
 var total = cartGrandTotal(cart);
 var pendingPrice = cart.some(isExplicitPricePending);
 if (total.exact > 0 || !pendingPrice) lines.push((hasWeosPending(cart) || pendingPrice ? 'Priced items subtotal: ' : 'Subtotal: ') + fmtINR(total.exact));
 if (pendingPrice) lines.push('Pending prices are not included in the subtotal.');
 lines.push('GST 18% extra · Transport per policy');
 lines.push('woodenmax.in');
 return lines.join('\n');
 }

 // wa.me prefills text only. For large quotes, preserve every item in a
 // copyable draft instead of silently dropping details at a URL length limit.
 function openEstimateWhatsApp (text, phone) {
 var base = 'https://wa.me/' + phone;
 var href = base + '?text=' + encodeURIComponent(text);
 if (href.length <= 6500) {
 window.open(href, '_blank', 'noopener');
 return true;
 }
 var id = 'wmLongWhatsAppDraft';
 var previous = document.getElementById(id);
 if (previous) previous.remove();
 var dialog = document.createElement('dialog');
 dialog.id = id;
 dialog.setAttribute('aria-label', 'WhatsApp estimate draft');
 dialog.style.cssText = 'width:min(92vw,520px);padding:16px;border:1px solid #cbd5e1;border-radius:12px;color:#0f172a;background:#fff;z-index:10010;';
 dialog.innerHTML = '<p><strong>Copy your full estimate</strong></p><p>This enquiry is too long to prefill. Copy it, then open WhatsApp and paste it. Use Download PDF in My Estimate to share the drawing.</p>' +
 '<textarea rows="8" readonly aria-label="Full WhatsApp enquiry" style="width:100%;box-sizing:border-box;"></textarea>' +
 '<p style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;"><button type="button" data-copy-quote>Copy details</button>' +
 '<a target="_blank" rel="noopener" data-open-wa>Open WhatsApp</a><button type="button" data-close-quote>Close</button></p><p role="status"></p>';
 var field = dialog.querySelector('textarea');
 field.value = text;
 dialog.querySelector('[data-open-wa]').href = base;
 dialog.querySelector('[data-copy-quote]').addEventListener('click', function () {
 field.focus();
 field.select();
 var hint = dialog.querySelector('[role="status"]');
 if (navigator.clipboard && navigator.clipboard.writeText) {
 navigator.clipboard.writeText(text).then(function () { hint.textContent = 'Copied.'; }, function () { hint.textContent = 'Text selected. Use Copy on your device.'; });
 } else hint.textContent = 'Text selected. Use Copy on your device.';
 });
 dialog.querySelector('[data-close-quote]').addEventListener('click', function () { dialog.remove(); });
 dialog.addEventListener('close', function () { dialog.remove(); }, {once:true});
 document.body.appendChild(dialog);
 if (typeof dialog.showModal === 'function') dialog.showModal();
 else dialog.setAttribute('open', '');
 return false;
 }

 function shareCartWhatsApp () {
 var cart = readCart();
 if (!cart.length) return;
 var lead = readLead();
 var text = buildCartShareText(cart);
 var phone = '917895328080';
 try {
 if (typeof window.trackEstimateShare === 'function') {
 window.trackEstimateShare('whatsapp', cart.length);
 }
 } catch (eWa) { /* optional */ }
 if (openEstimateWhatsApp(text, phone) && lead && lead.mobile) {
 showToast('success', 'Opening WhatsApp with your full quote breakdown. Our team: <strong>+91 78953 28080</strong>');
 }
 }

 function shareCartEmail () {
 var cart = readCart();
 if (!cart.length) return;
 var lead = readLead() || {};
 try {
 if (typeof window.trackEstimateShare === 'function') {
 window.trackEstimateShare('email', cart.length);
 }
 } catch (eEm) { /* optional */ }
 var body = buildLeadEmailBody(lead, cart, 'export-pdf');
 var subject = 'WoodenMax Quote — ' + (lead.name || 'Customer') + ' — ' + cart.length + ' item(s)';
 var to = lead.email || 'info@woodenmax.com';
 window.location.href = 'mailto:' + encodeURIComponent(to) +
 '?subject=' + encodeURIComponent(subject) +
 '&body=' + encodeURIComponent(body);
 }

 function injectCalcActionRow () {
 if ($('#calcActionRow')) return;
 if (document.getElementById('grill-add-to-quote')) return;
 var calc = getCalcContainer();
 if (!calc) return;
 var priceDisplay = calc.querySelector('.calc-price-display') ||
 $('#catalogCalcResult') ||
 $('#pricing-output');
 if (!priceDisplay) return;
 var row = document.createElement('div');
 row.className = 'calc-action-row';
 row.id = 'calcActionRow';
 row.hidden = true;
 row.innerHTML =
 '<button type="button" class="calc-add-cart-btn" data-action="add-to-cart">' +
 '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>' +
 '<span>' + UI.saveInline + '</span>' +
 '</button>' +
 '<p class="calc-action-note">Save each configuration to your project estimate, then tap <strong>View My Project Estimate</strong> for PDF, WhatsApp or email.</p>';
 var grillCart = calc.querySelector('#grill-quotation-cart');
 if (grillCart) {
 grillCart.insertAdjacentElement('afterend', row);
 } else {
 priceDisplay.insertAdjacentElement('afterend', row);
 }
 }

 // ---------- Auto-injected scaffolding ----------
 // On real product pages the sticky bar / cart sheet / form modal /
 // print stage are not authored in the HTML. We inject them once if
 // they're missing so every calculator page gets the new UX without
 // requiring per-page HTML edits.
 function bindAddToCartClick (btn, bar) {
 if (!btn || btn._wmCartBound) return;
 btn._wmCartBound = true;
 btn.addEventListener('click', function () {
 var before = readCart().length;
 var item = null;
 var grillEl = document.querySelector('[data-grill-calculator]');
 var grillInst = grillEl && grillEl._wmGrillsCalc;
 if (grillInst && typeof grillInst.addToQuotationAndGlobalCart === 'function') {
 item = grillInst.addToQuotationAndGlobalCart();
 } else {
 item = addCurrentToCart();
 }
 if (item) {
 var added = readCart().length - before;
 flashAddedFeedback(btn, added);
 try {
 if (typeof window.trackEstimateItemSaved === 'function') {
 var meta = readProductMeta();
 window.trackEstimateItemSaved(added, {
 totalItems: readCart().length,
 productName: displayProductName(item),
 amount: itemExactAmount(item)
 });
 } else if (typeof gtag === 'function') {
 gtag('event', 'estimate_item_saved', {
 event_category: 'Project Estimate',
 items_added: added,
 non_interaction: false
 });
 }
 } catch (eSave) { /* optional */ }
 if (bar) updateStickyBar(bar);
 var sheet = $('#calcBottomSheet');
 if (sheet && sheet.classList.contains(SHEET_OPEN)) renderSheet();
 showToast(
 'success',
 '<strong>' + (added > 1 ? added + ' configurations saved' : UI.toastSaved) + '</strong> ' + UI.toastOpenEstimate
 );
 }
 });
 }

 var CART_SHEET_HTML =
 // Bottom sheet (Project Estimate)
 '<div class="calc-bottom-sheet" id="calcBottomSheet" aria-hidden="true" role="dialog" aria-label="Your project estimate">' +
 '<div class="calc-sheet-backdrop"></div>' +
 '<div class="calc-sheet-panel">' +
 '<div class="calc-sheet-grabber" aria-hidden="true"></div>' +
 '<div class="calc-sheet-header">' +
 '<h3>' + UI.sheetTitle + ' <span class="calc-sheet-count" id="calcSheetCount">(0)</span></h3>' +
 '<button type="button" class="calc-sheet-close" aria-label="Close estimate">&times;</button>' +
 '</div>' +
 '<div class="calc-sheet-actions" id="calcSheetActions" hidden></div>' +
 '<div class="calc-sheet-scroll" id="calcSheetScroll">' +
 '<div class="calc-sheet-body" id="calcSheetBody"></div>' +
 '</div>' +
 '</div>' +
 '</div>' +

 // Gated lead form modal (Get-Exact / PDF)
 '<div class="calc-form-modal" id="calcFormModal" aria-hidden="true" role="dialog" aria-labelledby="calcFormTitle">' +
 '<div class="calc-form-backdrop"></div>' +
 '<div class="calc-form-panel">' +
 '<div class="calc-form-header">' +
 '<h3 id="calcFormTitle">Save &amp; Export PDF</h3>' +
 '<button type="button" class="calc-form-close" aria-label="Close form">&times;</button>' +
 '</div>' +
 '<form id="calcLeadForm" class="calc-form-body" onsubmit="return false;">' +
 '<p class="calc-form-intro" id="calcFormIntro">Fill your details to download a branded quote PDF. We will email a copy too if you share it.</p>' +
 '<div class="calc-pay-help calc-pay-help--loading" id="calcPayHelp" hidden>Loading payment mode…</div>' +
 '<div class="calc-form-grid">' +
 '<div class="calc-form-row"><label>Name <em>*</em></label><input type="text" name="name" placeholder="Your full name" required autocomplete="name"></div>' +
 '<div class="calc-form-row"><label>Mobile <em>*</em></label><input type="tel" name="mobile" placeholder="10-digit mobile" pattern="[0-9]{10}" required autocomplete="tel"></div>' +
 '<div class="calc-form-row"><label>City / Area / Pincode <em>*</em></label>' +
 '<input type="text" name="city" placeholder="Type city, area or PIN — e.g. Tejalhera or 500001" required autocomplete="off">' +
 '<input type="hidden" name="pincode"><input type="hidden" name="area"><input type="hidden" name="district"><input type="hidden" name="state">' +
 '</div>' +
 '<div class="calc-form-row calc-form-row-full"><label>Site address <small>(optional)</small></label>' +
 '<input type="text" name="address" placeholder="Flat / street / landmark for delivery" autocomplete="street-address">' +
 '</div>' +
 '<div class="calc-form-row"><label>Email <small>(optional)</small></label><input type="email" name="email" placeholder="Your email for quote follow-up" autocomplete="email"></div>' +
 '<div class="calc-form-row calc-form-row-full"><label>I am a <em>*</em></label>' +
 '<select name="role" required>' +
 '<option value="">Select\u2026</option>' +
 '<option>Home Owner</option>' +
 '<option>Architect</option>' +
 '<option>Interior Designer</option>' +
 '<option>Builder / Developer</option>' +
 '<option>Project Engineer</option>' +
 '</select>' +
 '</div>' +
 '</div>' +
 '<button type="submit" class="calc-form-submit" id="calcFormSubmit"><span class="calc-form-submit-label">Download Quote PDF</span></button>' +
 '<p class="calc-form-trust">' +
 '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>' +
 ' Your details are used only for this quote. No spam, no third-party sharing.' +
 '</p>' +
 '</form>' +
 '</div>' +
 '</div>' +

 '<button type="button" class="wm-global-quote-cart" id="wmGlobalQuoteCart" aria-label="Open project estimate">' +
 '<span class="wm-quote-cart-total" id="wmQuoteCartTotal" hidden></span>' +
 '<span class="wm-quote-cart-fab-main">' +
 '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
 '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>' +
 '</svg>' +
 '<span class="wm-global-quote-cart-label">' + UI.fabLabel + '</span>' +
 '<span class="wm-global-quote-cart-count">0</span>' +
 '</span>' +
 '</button>';

 function ensurePrintStage () {
 var stage = document.getElementById('calcPrintStage');
 if (!stage) {
 stage = document.createElement('div');
 stage.id = 'calcPrintStage';
 stage.className = 'calc-print-stage';
 stage.setAttribute('aria-hidden', 'true');
 document.body.appendChild(stage);
 return;
 }
 if (stage.parentElement !== document.body) {
 document.body.appendChild(stage);
 }
 }

 function buildCartScaffolding () {
 ensurePrintStage();
 if (document.getElementById('calcBottomSheet')) {
 ensureCartSheetLayout();
 return;
 }
 var holder = document.createElement('div');
 holder.setAttribute('data-calc-mobile-ux-scaffold', 'cart');
 holder.innerHTML = CART_SHEET_HTML;
 document.body.appendChild(holder);
 ensureCartSheetLayout();
 }

 function buildCalcStickyBar () {
 if (!getCalcContainer()) return;
 var existingBar = document.getElementById('calcStickyBar');
 if (existingBar) {
 migrateStickyBarLayout(existingBar);
 configureGrillStickyBar(existingBar);
 bindStickyViewEstimate(existingBar);
 injectCalcActionRow();
 return;
 }

 var grillPage = isGrillCalcPage();
 var cartSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>';

 var holder = document.createElement('div');
 holder.setAttribute('data-calc-mobile-ux-scaffold', 'sticky');
 holder.innerHTML =
 '<div class="calc-sticky-bar" id="calcStickyBar">' +
 '<div class="calc-sticky-bar-content">' +
 '<button type="button" class="calc-sticky-view-estimate" data-action="open-estimate" title="Open your saved project estimate">' +
 '<span class="calc-sticky-view-stack">' +
 '<span class="calc-sticky-view-label">' + UI.viewEstimate + '</span>' +
 '<span class="calc-sticky-view-meta is-placeholder">Nothing saved yet</span>' +
 '</span>' +
 '</button>' +
 '<button type="button" class="calc-sticky-add calc-sticky-add--cart" data-action="add-to-cart-sticky" hidden title="Save to your project estimate">' +
 cartSvg +
 '<span>' + UI.saveSticky + '</span>' +
 '</button>' +
 '</div>' +
 '</div>';

 document.body.appendChild(holder);
 var newBar = document.getElementById('calcStickyBar');
 configureGrillStickyBar(newBar);
 bindStickyViewEstimate(newBar);
 injectCalcActionRow();
 }

 function buildScaffolding () {
 buildCartScaffolding();
 buildCalcStickyBar();
 }

 // One small, layout-free squash and stretch after a successful local add.
 var estimatePulseQueued = false;
 function scheduleEstimatePulse () {
 if (estimatePulseQueued || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
 estimatePulseQueued = true;
 window.requestAnimationFrame(function () {
 estimatePulseQueued = false;
 var sheet = document.getElementById('calcBottomSheet');
 if (sheet && sheet.classList.contains(SHEET_OPEN)) return;
 var sticky = document.querySelector('#calcStickyBar.is-visible .calc-sticky-view-estimate');
 var button = sticky && sticky.getClientRects().length ? sticky : document.querySelector('#wmGlobalQuoteCart:not([hidden])');
 if (!button || !button.getClientRects().length || typeof button.animate !== 'function') return;
 if (button._wmEstimatePulse) button._wmEstimatePulse.cancel();
 button._wmEstimatePulse = button.animate([
   { transform:'scale(1)', transformOrigin:'left bottom', offset:0 },
   { transform:'scale(1.09,1.13)', transformOrigin:'left bottom', offset:.30 },
   { transform:'scale(.985,.97)', transformOrigin:'left bottom', offset:.60 },
   { transform:'scale(1.012,1.018)', transformOrigin:'left bottom', offset:.80 },
   { transform:'scale(1)', transformOrigin:'left bottom', offset:1 }
 ], {duration:430,easing:'ease-out'});
 });
 }

 var cartUiWired = false;

 function wireGlobalCartUi () {
 if (cartUiWired) return;
 cartUiWired = true;

 var sheet = $('#calcBottomSheet');
 var modal = $('#calcFormModal');

 var globalBtn = document.getElementById('wmGlobalQuoteCart');
 if (globalBtn) {
 globalBtn.addEventListener('click', function () {
 if (sheet && sheet.classList.contains(SHEET_OPEN)) closeSheet(); else openSheet();
 });
 }

 if (sheet) {
 var bd = sheet.querySelector('.calc-sheet-backdrop');
 if (bd) bd.addEventListener('click', closeSheet);
 var cl = sheet.querySelector('.calc-sheet-close');
 if (cl) cl.addEventListener('click', closeSheet);

 sheet.addEventListener('click', function (e) {
 var t = e.target.closest && e.target.closest('[data-cart-action]');
 if (!t) return;
 var action = t.getAttribute('data-cart-action');
 var bar = $('#calcStickyBar');
 if (action === 'remove') {
 removeFromCart(t.getAttribute('data-cart-id'));
 if (bar) updateStickyBar(bar);
 renderSheet();
 } else if (action === 'edit') {
 startItemEdit(t.getAttribute('data-cart-id'));
 } else if (action === 'add-more' || action === 'close') {
 closeSheet();
 var c = getCalcContainer();
 if (c) setTimeout(function () { c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 350);
 } else if (action === 'export-pdf') {
 try {
 if (typeof window.trackEstimateEvent === 'function') {
 window.trackEstimateEvent('estimate_pdf_request', {
 event_label: 'Download PDF Clicked',
 estimate_item_count: readCart().length,
 non_interaction: false
 });
 }
 } catch (ePdfReq) { /* optional */ }
 var estimate = readCart();
 if (hasGateEstimate(estimate) || hasTelescopicEstimate(estimate)) downloadProjectQuote({}, estimate, t, true);
 else openForm('export-pdf');
 } else if (action === 'book-order') {
 openForm('book-order', fullPaymentMode(readCart()));
 } else if (action === 'request-order') {
 var orderCart = readCart();
 if (orderCart.length) openEstimateWhatsApp(buildOrderReviewText(orderCart), '917895328080');
 } else if (action === 'share-whatsapp') {
 shareCartWhatsApp();
 } else if (action === 'share-email') {
 shareCartEmail();
 }
 });

 var grabber = sheet.querySelector('.calc-sheet-grabber');
 var panel = sheet.querySelector('.calc-sheet-panel');
 if (grabber && panel) {
 var sy = null, dy = 0;
 grabber.addEventListener('touchstart', function (e) {
 if (!e.touches || !e.touches[0]) return;
 sy = e.touches[0].clientY; dy = 0;
 panel.style.transition = 'none';
 }, { passive: true });
 grabber.addEventListener('touchmove', function (e) {
 if (sy == null || !e.touches || !e.touches[0]) return;
 dy = Math.max(0, e.touches[0].clientY - sy);
 panel.style.transform = 'translateY(' + dy + 'px)';
 }, { passive: true });
 grabber.addEventListener('touchend', function () {
 panel.style.transition = ''; panel.style.transform = '';
 if (dy > 80) closeSheet();
 sy = null;
 });
 }
 }

 if (modal) {
 var fbd = modal.querySelector('.calc-form-backdrop');
 if (fbd) fbd.addEventListener('click', closeForm);
 var fcl = modal.querySelector('.calc-form-close');
 if (fcl) fcl.addEventListener('click', closeForm);
 var form = $('#calcLeadForm');
 if (form && !form._wmLeadBound) {
 form._wmLeadBound = true;
 form.addEventListener('submit', handleFormSubmit);
 }
 }

 if (!window._wmCartEscapeBound) {
 window._wmCartEscapeBound = true;
 document.addEventListener('keydown', function (e) {
 if (e.key !== 'Escape') return;
 var m = $('#calcFormModal');
 var s = $('#calcBottomSheet');
 if (m && m.classList.contains(MODAL_OPEN)) { closeForm(); return; }
 if (s && s.classList.contains(SHEET_OPEN)) { closeSheet(); }
 });
 }

 // The store owns cross-tab sync; it re-broadcasts as wm-cart-updated.
 document.addEventListener('wm-cart-updated', function () { syncCartBadges(); });
 document.addEventListener('wm-quote-event', function (e) {
 if (e.detail && e.detail.event === 'ProductAdded') scheduleEstimatePulse();
 });
 window.addEventListener('pageshow', function () {
 syncCartBadges();
 var b = $('#calcStickyBar');
 if (b) updateStickyBar(b);
 });
 }

 function initGlobalCart () {
 try { ensurePrintStage(); } catch (e0) {}
 try { buildCartScaffolding(); } catch (e) {}
 try { wireGlobalCartUi(); } catch (e2) {}
 syncCartBadges();
 }

 // ---------- Init ----------
 function init () {
 initGlobalCart();

 try { buildCalcStickyBar(); } catch (e) {}
 try { injectCalcActionRow(); } catch (e2) {}

 var bar = $('#calcStickyBar') || $('.calc-sticky-bar');
 var sheet = $('#calcBottomSheet');
 var calc = getCalcContainer();

 if (!calc) return;
 if (!bar) {
 try { buildCalcStickyBar(); } catch (e3) {}
 bar = $('#calcStickyBar');
 }
 if (!bar) return;
 var stickyY = window.scrollY || window.pageYOffset || 0;
 document.body.classList.add(BODY_FLAG);
 syncCartBadges();

 updateStickyBar(bar);
 syncAddToCartRow();
 setTimeout(function () {
 bar.classList.add(BAR_VISIBLE);
 // Sticky bar / body padding must not walk the page after refresh restore.
 if (window.WMScrollStable && typeof window.WMScrollStable.restore === 'function') {
 window.WMScrollStable.restore(stickyY);
 } else {
 try { window.scrollTo({ top: stickyY, left: 0, behavior: 'auto' }); } catch (eSticky) { window.scrollTo(0, stickyY); }
 }
 }, 350);

 try {
 if (typeof trackCalculatorPageView === 'function') {
 var meta = readProductMeta();
 trackCalculatorPageView(meta.key || calc.id || location.pathname, meta.name || document.title);
 }
 } catch (ePv) { /* optional */ }

 var debounceTimer = null;
 function scheduleUpdate () {
 if (debounceTimer) clearTimeout(debounceTimer);
 debounceTimer = setTimeout(function () {
 updateStickyBar(bar);
 syncAddToCartRow();
 }, 150);
 }
 ['input','change','click'].forEach(function (evt) {
 calc.addEventListener(evt, scheduleUpdate, true);
 });
 document.addEventListener('wm-quote-price-update', scheduleUpdate);
 document.addEventListener('wm-catalog-calc-updated', scheduleUpdate);
 var totalEl = $('#calc-result-total');
 if (totalEl && typeof MutationObserver !== 'undefined') {
 new MutationObserver(scheduleUpdate).observe(totalEl, {
 childList: true, characterData: true, subtree: true
 });
 }
 var grillGrandEl = $('#grill-result-grand');
 if (grillGrandEl && typeof MutationObserver !== 'undefined') {
 new MutationObserver(scheduleUpdate).observe(grillGrandEl, {
 childList: true, characterData: true, subtree: true
 });
 }

 $$('[data-action="add-to-cart"]').forEach(function (addBtn) {
 bindAddToCartClick(addBtn, bar);
 });
 var addSticky = bar.querySelector('[data-action="add-to-cart-sticky"]');
 bindAddToCartClick(addSticky, bar);

 bindStickyViewEstimate(bar);
 configureGrillStickyBar(bar);

 if (document.querySelector('[data-grill-calculator]')) {
 setTimeout(function () {
 try { injectCalcActionRow(); } catch (eGrill) {}
 syncAddToCartRow();
 syncGrillAddButton();
 updateStickyBar(bar);
 $$('[data-action="add-to-cart"]').forEach(function (addBtn) {
 bindAddToCartClick(addBtn, bar);
 });
 }, 120);
 }
 }

 // ============================================================
 // SITE-WIDE CLEANUP MODULE
 //
 // Run on every page that loads this script. Cleans up the legacy
 // CTAs and dark sections that conflict with the new unified
 // "Get Exact" funnel, and injects the EEAT strip + tighter FAB
 // visibility so all product pages behave identically without
 // touching individual HTML files.
 // ============================================================

 function isInsideNavOrFooter (el) {
 if (!el || !el.closest) return false;
 return !!(
 el.closest('nav') ||
 el.closest('footer') ||
 el.closest('.navbar') ||
 el.closest('.nav-menu') ||
 el.closest('.mobile-menu') ||
 el.closest('.footer') ||
 el.closest('.footer-links') ||
 el.closest('.footer-content') ||
 el.closest('.demo-nav') || // demo only
 el.closest('.demo-mini-footer') // demo only
 );
 }

 /**
 * Hide every body-level Contact-Us / WhatsApp / "Request a quote"
 * CTA link. Navbar and footer instances are kept (they are
 * legitimate navigation, not conversion CTAs). Phone (tel:) links
 * are intentionally kept everywhere — owner said only WhatsApp +
 * Contact are removed.
 */
 function cleanupBodyCtas () {
 var selectors = [
 'a[href*="wa.me"]',
 'a[href*="whatsapp.com"]',
 'a[href*="api.whatsapp"]',
 'a[href$="contact.html"]',
 'a[href*="contact?"]',
 'a[href$="/contact"]',
 'a[href*="/contact?"]',
 'a[href*="contact?product"]'
 ];
 var ctaTextPatterns = /(^|\s)(get\s+free\s+quote|request\s+(free\s+)?quote|free\s+(site\s+)?quote|book\s+(free\s+)?(site\s+visit|consultation)|free\s+consultation|request\s+callback)(\s|$)/i;

 var links = document.querySelectorAll(selectors.join(','));
 Array.prototype.forEach.call(links, function (a) {
 if (isInsideNavOrFooter(a)) return;
 if (a.closest('.catalog-hub-section--priority, .catalog-hub-grid')) return;
 a.style.display = 'none';
 a.setAttribute('data-cta-removed', '1');
 });

 // Also hide standalone text buttons matching the conversion-CTA
 // phrases even if their href isn't /contact (some pages use
 // mailto: or onclick handlers).
 var allButtons = document.querySelectorAll('a, button');
 Array.prototype.forEach.call(allButtons, function (el) {
 if (isInsideNavOrFooter(el)) return;
 if (el.closest('.catalog-hub-section--priority, .catalog-hub-grid')) return;
 if (el.hasAttribute('data-cta-removed')) return;
 var txt = (el.textContent || '').trim();
 if (!txt || txt.length > 60) return;
 if (ctaTextPatterns.test(txt)) {
 el.style.display = 'none';
 el.setAttribute('data-cta-removed', '1');
 }
 });
 }

 function isCatalogHubSection (sec) {
 if (!sec) return false;
 if (sec.classList.contains('catalog-hub-section--priority')) return true;
 if (sec.querySelector('.catalog-hub-grid')) return true;
 var hubId = sec.id || '';
 if (/^(pergola-products|louver-products|mirror-product-lines)$/.test(hubId)) return true;
 return false;
 }

 /**
 * Hide the final dark "Want a … / site assessment / Request a quote"
 * section that appears at the bottom of most product pages.
 * Identified by a heading that starts with "Want a" or contains
 * "site assessment" + at least one removed Contact CTA inside.
 */
 function removeFinalCtaSection () {
 var hubPage = !!document.querySelector('.catalog-hub-grid, .catalog-hub-section--priority, #pergola-products, #mirror-product-lines, #louver-products');
 var sections = document.querySelectorAll('section');
 Array.prototype.forEach.call(sections, function (sec) {
 if (sec.hasAttribute('data-final-cta-removed')) return;
 if (isCatalogHubSection(sec)) return;
 /* Keep hub estimate / site-visit CTAs — we inject "View My Project Estimate" there */
 if (hubPage && sec.classList.contains('cluster-final-cta')) return;
 var heading = sec.querySelector('h2, h3');
 var hText = heading ? (heading.textContent || '').trim() : '';
 var bodyText = (sec.textContent || '').toLowerCase();
 var looksLikeFinalCta =
 /^want\s+a\b/i.test(hText) ||
 /free\s+site\s+visit/.test(bodyText) ||
 /book\s+free\s+site\s+visit/.test(bodyText);
 if (!looksLikeFinalCta) return;

 // Must contain (or have contained) a Contact / Quote CTA.
 var hasGoneCta = sec.querySelector('[data-cta-removed]') ||
 /get\s+free\s+quote|book\s+free\s+site\s+visit/i.test(bodyText);
 if (!hasGoneCta) return;

 sec.style.display = 'none';
 sec.setAttribute('data-final-cta-removed', '1');
 });
 }

 /**
 * Inject the 4-card EEAT manufacturer trust strip directly above
 * the calculator container, but only on pages that don't already
 * carry an `.eeat-block` (e.g. the demo page).
 */
 function isMirrorContext () {
 if (document.body.classList.contains('silo-mirror-profiles')) return true;
 return /\/products\/mirror-profiles\//i.test(location.pathname || '');
 }

 function injectEeatBlock () {
 if (document.querySelector('[data-grill-calculator]')) return;
 if (document.querySelector('.eeat-block')) return;
 if (document.body.classList.contains('catalog-seo-page') && document.body.classList.contains('silo-mirror-profiles')) {
 return;
 }
 var calc = getCalcContainer();
 if (!calc) return;
 var section = calc.closest('section') || calc.parentElement;
 if (!section || !section.parentElement) return;

 var mirrorCtx = isMirrorContext();
 var wrap = document.createElement('section');
 wrap.className = 'eeat-block';
 wrap.setAttribute('data-eeat-injected', '1');
 wrap.innerHTML =
 '<div class="container">' +
 '<div class="eeat-strip">' +
 eeatCard(
 '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6"/></svg>',
 'Own Manufacturing Unit',
 'Not a reseller \u2014 we fabricate &amp; install ourselves'
 ) +
 eeatCard(
 '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
 '15+ Years \u2022 Since 2008',
 '500+ residential &amp; commercial projects delivered'
 ) +
 eeatCard(
 '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
 '100+ Live Metro Projects',
 'Hyderabad \u2022 Delhi \u2022 Mumbai \u2022 Bangalore \u2022 Pune \u2022 Jaipur \u2022 Lucknow'
 ) +
 eeatCard(
 '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="m9 14-2 7 5-3 5 3-2-7"/></svg>',
 '10-Year Profile Warranty',
 'ISO 9001 fabrication \u2022 Qualicoat Class 1 paint'
 ) +
 '</div>' +
 // Compact trust-bar below the 4 cards — converts CTR by hitting
 // free-visit / speed / pricing-transparency / social-proof objections.
 '<div class="eeat-trust-bar" role="note">' +
 (mirrorCtx ? '' : '<span class="eeat-trust-sitevisit"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 12 2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg> <strong>site assessment</strong> \u2014 <strong>final approval on site</strong></span>') +
 '<span><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 11 3 3 11 3"/><line x1="3" y1="3" x2="11" y2="11"/><polyline points="21 13 21 21 13 21"/><line x1="21" y1="21" x2="13" y2="13"/></svg> <strong>GST 18%</strong> extra, transparently shown</span>' +
 '<span><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="3" width="15" height="13" rx="1"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg> <strong>Included transport</strong> on \u20b915L+ orders <em>(\u2264 1,000 km from HYD)</em></span>' +
 '<span><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg> <strong>4.8/5</strong> from 500+ clients</span>' +
 '</div>' +
 '</div>';

 section.insertAdjacentElement('afterend', wrap);
 }

 function eeatCard (svgHtml, title, sub) {
 return '<div class="eeat-strip-item">' +
 '<span class="eeat-strip-icon" aria-hidden="true">' + svgHtml + '</span>' +
 '<div><strong>' + title + '</strong><small>' + sub + '</small></div>' +
 '</div>';
 }

 /**
 * FAB hide/show is handled by js/floating-calc-button.js (IntersectionObserver + overlay classes).
 */
 function enforceStrictFabHide () {
 syncFabOverlayBodyClasses();
 }

 // ---------- Site-wide cleanup bootstrap ----------
 function hideLegacyInlineCalcForm () {
 if (!document.body.classList.contains(BODY_FLAG)) return;
 var legacy = document.getElementById('calc-user-form');
 if (legacy) {
 legacy.style.display = 'none';
 legacy.setAttribute('aria-hidden', 'true');
 }
 }

 /**
 * Hub pages (mirror, pergola, louvers, …) often have product cards but no
 * sticky calculator bar. Give a clear path to open the shared estimate /
 * add configs from child product pages.
 */
 function injectHubEstimatePath () {
 var isHub = document.querySelector('.catalog-hub-grid, .catalog-hub-section--priority, #pergola-products, #mirror-product-lines, #louver-products');
 if (!isHub) return;

 function openEstimate (e) {
 if (e) e.preventDefault();
 if (window.WoodenMaxQuote && typeof window.WoodenMaxQuote.openCart === 'function') {
 window.WoodenMaxQuote.openCart();
 return;
 }
 var fab = document.getElementById('wmGlobalQuoteCart');
 if (fab) fab.click();
 }

 var hero = document.querySelector('.cluster-hero-cta');
 if (hero && !hero.querySelector('[data-wm-hub-estimate]')) {
 var heroBtn = document.createElement('button');
 heroBtn.type = 'button';
 heroBtn.className = 'cluster-cta-secondary';
 heroBtn.setAttribute('data-wm-hub-estimate', '1');
 heroBtn.textContent = 'View My Project Estimate';
 heroBtn.addEventListener('click', openEstimate);
 hero.appendChild(heroBtn);
 }

 var finalBox = document.querySelector('.cluster-final-cta .container');
 if (finalBox && !finalBox.querySelector('[data-wm-hub-estimate]')) {
 var note = document.createElement('p');
 note.className = 'cluster-prose';
 note.style.marginTop = '0.75rem';
 note.innerHTML = 'Already configured products? Open your shared estimate to download PDF, WhatsApp or checkout. Or pick a product card above to add more sizes.';
 var finalBtn = document.createElement('button');
 finalBtn.type = 'button';
 finalBtn.className = 'cluster-cta-secondary';
 finalBtn.setAttribute('data-wm-hub-estimate', '1');
 finalBtn.style.marginLeft = '0.5rem';
 finalBtn.textContent = 'View My Project Estimate';
 finalBtn.addEventListener('click', openEstimate);
 finalBox.appendChild(note);
 finalBox.appendChild(finalBtn);
 }
 }

 function siteCleanupInit () {
 var run = function () {
 try { cleanupBodyCtas(); } catch (e) {}
 try { removeFinalCtaSection(); } catch (e) {}
 try { injectEeatBlock(); } catch (e) {}
 try { enforceStrictFabHide(); } catch (e) {}
 try { hideLegacyInlineCalcForm(); } catch (e) {}
 try { injectHubEstimatePath(); } catch (eHub) {}
 };
 if (window.WMScrollStable && typeof window.WMScrollStable.around === 'function') {
 window.WMScrollStable.around(run);
 } else {
 var y = window.scrollY || window.pageYOffset || 0;
 run();
 try { window.scrollTo({ top: y, left: 0, behavior: 'auto' }); } catch (eY) { window.scrollTo(0, y); }
 }
 }

 function currentSelectedRows () {
 var rows = readAllRowSnapshots();
 if (!rows.length) {
 var live = snapshotLiveCalc();
 if (live) rows = [live];
 }
 return rows.map(enrichCartItemForPrint);
 }

 window.WoodenMaxQuote = {
 addCurrent: addCurrentToCart,
 readCart: readCart,
 addGrillConfiguration: addGrillConfiguration,
 removeGrillConfiguration: removeGrillConfiguration,
 captureGrillDrawing: grillDrawingData,
 openCart: openSheet,
 openExactForm: function () { openForm('exact'); },
 openPdfForm: function (scope) {
 if (scope === 'current') openForm('export-pdf', null, currentSelectedRows());
 else openForm('export-pdf');
 },
 canPayCurrent: function () { return canPayFull(currentSelectedRows()); },
 openBookOrder: function (payChoice) {
 if (payChoice !== 'mirror_full' && payChoice !== 'order_full') return;
 var rows = currentSelectedRows();
 openForm('book-order', fullPaymentMode(rows), rows);
 },
 readSnapshot: readQuoteSnapshot,
 refresh: function () {
 try { injectCalcActionRow(); } catch (e) {}
 syncCartBadges();
 syncAddToCartRow();
 syncGrillAddButton();
 var bar = $('#calcStickyBar');
 if (bar) updateStickyBar(bar);
 if (bar) {
 $$('[data-action="add-to-cart"]').forEach(function (addBtn) {
 bindAddToCartClick(addBtn, bar);
 });
 bindAddToCartClick(bar.querySelector('[data-action="add-to-cart-sticky"]'), bar);
 }
 },
 ensureCalcActions: function () {
 try { injectCalcActionRow(); } catch (e) {}
 }
 };

 /** Bump with standard-size-packages.js when package loader contract changes. */
 var STD_PKG_SCRIPT_V = '20261219-priced-estimate';

 /** Live standard-size package cards (windows + showers) — rates from products.json */
 function loadStandardSizePackages (onReady) {
 function mount () {
 if (window.WMStandardPackages && typeof window.WMStandardPackages.mountAll === 'function') {
 try { window.WMStandardPackages.mountAll(); } catch (eMount) { /* ignore */ }
 }
 if (typeof onReady === 'function') {
 /* mountAll is async (rates fetch); wait until SSR section is click-bound */
 var tries = 0;
 (function waitBound () {
 tries += 1;
 var bound = document.querySelector('.wm-std-pkg[data-pkg-bound="1"]');
 if (bound || tries > 100) {
 try { onReady(); } catch (eReady) { /* ignore */ }
 return;
 }
 setTimeout(waitBound, 50);
 })();
 }
 }
 if (window.WMStandardPackages) {
 mount();
 return;
 }
 var existing = document.getElementById('wm-std-pkg-script');
 if (existing) {
 existing.addEventListener('load', mount);
 return;
 }
 var s = document.createElement('script');
 s.id = 'wm-std-pkg-script';
 s.src = jsPathPrefix() + 'standard-size-packages.js?v=' + STD_PKG_SCRIPT_V;
 s.defer = true;
 s.setAttribute('data-wm-std-pkg', STD_PKG_SCRIPT_V);
 s.onload = mount;
 document.head.appendChild(s);
 }

 /** Wave C2: when SSR package cards exist, do not cold-fetch the package module. */
 function pageHasSsrStandardPackages () {
 return !!document.querySelector(
 '.wm-std-pkg[data-ssr="1"], #wm-standard-packages[data-ssr="1"],' +
 ' #wm-standard-packages-pergola[data-ssr="1"], #wm-standard-packages-mirror[data-ssr="1"]'
 );
 }

 function scheduleStandardSizePackages () {
 if (!pageHasSsrStandardPackages()) {
 loadStandardSizePackages();
 return;
 }

 var started = false;
 var replaying = false;
 var pendingBtn = null;
 var idleId = null;
 var idleTimer = null;
 var io = null;

 function cleanupObservers () {
 if (idleId != null && typeof cancelIdleCallback === 'function') {
 try { cancelIdleCallback(idleId); } catch (eC) { /* ignore */ }
 idleId = null;
 }
 if (idleTimer != null) {
 clearTimeout(idleTimer);
 idleTimer = null;
 }
 if (io) {
 try { io.disconnect(); } catch (eIo) { /* ignore */ }
 io = null;
 }
 }

 function finishBridge () {
 document.removeEventListener('click', onPkgClickBridge, true);
 cleanupObservers();
 if (!pendingBtn) return;
 var btn = pendingBtn;
 pendingBtn = null;
 replaying = true;
 try { btn.click(); } catch (eClick) { /* ignore */ }
 replaying = false;
 }

 function startLoad (reason) {
 if (started) return;
 started = true;
 cleanupObservers();
 loadStandardSizePackages(finishBridge);
 }

 function onPkgClickBridge (e) {
 if (replaying) return;
 var btn = e.target && e.target.closest ? e.target.closest('.wm-std-pkg [data-action]') : null;
 if (!btn) return;
 var section = btn.closest('.wm-std-pkg');
 if (section && section.getAttribute('data-pkg-bound') === '1') return;
 e.preventDefault();
 e.stopPropagation();
 if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
 pendingBtn = btn;
 startLoad('cta');
 }

 document.addEventListener('click', onPkgClickBridge, true);

 var section =
 document.querySelector('#wm-standard-packages[data-ssr="1"]') ||
 document.querySelector('#wm-standard-packages-pergola[data-ssr="1"]') ||
 document.querySelector('#wm-standard-packages-mirror[data-ssr="1"]') ||
 document.querySelector('.wm-std-pkg[data-ssr="1"]');

 if (typeof IntersectionObserver === 'function' && section) {
 io = new IntersectionObserver(function (entries) {
 for (var i = 0; i < entries.length; i++) {
 if (entries[i].isIntersecting) {
 startLoad('near');
 return;
 }
 }
 }, { root: null, rootMargin: '280px 0px', threshold: 0.01 });
 io.observe(section);
 }

 if (typeof requestIdleCallback === 'function') {
 idleId = requestIdleCallback(function () { startLoad('idle'); }, { timeout: 4000 });
 } else {
 idleTimer = setTimeout(function () { startLoad('idle'); }, 2500);
 }
 }

 if (document.readyState === 'loading') {
 document.addEventListener('DOMContentLoaded', function () {
 init();
 siteCleanupInit();
 scheduleStandardSizePackages();
 });
 } else {
 init();
 siteCleanupInit();
 scheduleStandardSizePackages();
 }
})();

// Powder samples are visual only unless a chip maps to an existing named option.
// The original selects stay in place for price, state restoration and exports.
(function () {
 'use strict';
 var palette = [
  ['Matt Black', '#282a2d', ['black', 'matt-black', 'matte-black', 'jet-black']],
  ['Dark Grey', '#4b5057', ['anthracite', 'anthracite-grey', 'dark-grey']],
  ['Champagne', '#9e8967', ['champagne', 'champagne-beige']],
  ['Traffic White', '#edece7', ['white', 'traffic-white', 'classic-white']],
  ['Mid Grey', '#72777b', ['grey', 'mid-grey', 'medium-grey']]
 ];
 var selectors = 'select[name="finish"],select[id="calc-color"],select[id="calc-coating"],select[id="grill-coating-finish"],select[id="select-coating"],select[id="calc-bottom-finish"],select[id="calc-handrail-finish"]';
 var samplesOnly = '#calc-coating,#grill-coating-finish,#select-coating,#calc-bottom-finish,#calc-handrail-finish';
 var shades = new WeakMap();
 function slug(value) { return String(value || '').trim().toLowerCase().replace(/[\s_]+/g, '-'); }
 function options(control) { return Array.from(control.options); }
 function coatingType(control) {
  return control.matches(samplesOnly) || options(control).some(function (option) {
   return /\bpowder\b/i.test(option.textContent);
  });
 }
 function alreadyHasPicker(control) {
  var form = control.closest('form');
  return !!(form && form.querySelector('.wm-finish-chips')) ||
   (control.name === 'finish' && !!document.querySelector('script[src*="/js/window-finish-swatches.js"]'));
 }
 function mount(control) {
  if (control.disabled || alreadyHasPicker(control)) return;
  // Non-powder finish lists (e.g. gold PVD) and old unrelated selectors stay unchanged.
  var qualified = coatingType(control) ||
   (control.id === 'calc-color' && !!document.querySelector('#calc-coating'));
  if (!qualified) return;
  var host = control.closest('.calc-group,.pergola-field-cell') || control.parentElement;
  if (!host) return;
  var types = control.matches(samplesOnly) || options(control).some(function (o) {
   return ['plain','texture','smooth','wooden','standard'].includes(slug(o.value));
  });
  if (types && host.querySelector('select[id="calc-color"]') &&
      Array.from(host.querySelector('select[id="calc-color"]').options).some(function (o) {
       return palette.some(function(row){return row[2].includes(slug(o.value));});
      })) return;
  // A type selector and separate actual colour selector need only one palette.
  if (control.id === 'calc-coating' && Array.from(document.querySelectorAll('select[id="calc-color"]')).some(function (c) {
   return options(c).some(function(o){return palette.some(function(row){return row[2].includes(slug(o.value));});});
  })) return;
  var label = control.getAttribute('aria-label') ||
   Array.from(control.labels || []).map(function(el){
    return Array.from(el.childNodes).filter(function(n){return n.nodeType === 3;}).map(function(n){return n.textContent;}).join(' ').trim();
   }).find(Boolean) ||
   'Powder coating';
  // If two coating-class controls share a calculator (e.g. railing), show
  // just one clearly marked set of non-billable reference samples.
  var scope = control.closest('form,[data-iron-configurator],.calc-container,.calculator-section') || document;
  if (types && scope.querySelector('.wm-powder-guide--samples')) return;
  if (shades.has(control)) return;
  var toolbar = document.createElement('div');
  toolbar.className = 'wm-powder-guide'+(types ? ' wm-powder-guide--samples' : '');
  toolbar.setAttribute('role','group');
  toolbar.setAttribute('aria-label',label+' colour samples');
  var heading = document.createElement('span');
  heading.className = 'wm-powder-guide-label';
  heading.textContent = 'Powder colour samples';
  toolbar.append(heading);
  var rowEl = document.createElement('div');
  rowEl.className = 'wm-powder-guide-row';
  var bindings = [];
  palette.forEach(function (chip) {
   var option = types ? null : options(control).find(function(o){return !o.disabled && chip[2].includes(slug(o.value));});
   var tile = document.createElement(option ? 'button' : 'span');
   tile.className = 'wm-powder-guide-tile';
   var name = option ? option.textContent.trim() : chip[0]+' (reference only)';
   tile.setAttribute('aria-label',name);
   tile.title = name;
   if (option) {
    tile.type = 'button';
    tile.addEventListener('click',function () {
     if (control.disabled || option.disabled || !option.isConnected) return;
     control.value = option.value;
     control.dispatchEvent(new Event('input',{bubbles:true}));
     control.dispatchEvent(new Event('change',{bubbles:true}));
     sync();
    });
    bindings.push([tile, option]);
   } else tile.setAttribute('role','img');
   var fill = document.createElement('i');
   fill.style.backgroundColor = chip[1];
   fill.setAttribute('aria-hidden','true');
   tile.append(fill);
   rowEl.append(tile);
  });
  var note = document.createElement('small');
  note.textContent = bindings.length
   ? 'Only available colours can be selected. Other colours are reference samples, not quote options.'
   : 'Reference only. Choose the coating type above; final colour is confirmed separately.';
  toolbar.append(rowEl,note);
  (control.closest('label') || control).insertAdjacentElement('afterend',toolbar);
  function sync() {
   toolbar.hidden = control.hidden || control.disabled;
   bindings.forEach(function (pair) {
    pair[0].disabled = control.disabled || pair[1].disabled || !pair[1].isConnected;
    pair[0].setAttribute('aria-pressed',String(control.value === pair[1].value));
   });
  }
  control.addEventListener('change',sync);
  shades.set(control,sync);
  sync();
 }
 function init() {
  var style = document.createElement('style');
  style.id = 'wm-powder-guide-style';
  style.textContent = '.wm-powder-guide{margin:.45rem 0 .25rem;text-align:left;color:#38423f;font-size:.8rem}.wm-powder-guide-label{display:block;font-weight:600;margin:0 0 .15rem}.wm-powder-guide-row{display:flex;flex-wrap:wrap;gap:.25rem}.wm-powder-guide-tile{box-sizing:border-box;display:inline-grid;place-items:center;width:44px;height:44px;padding:3px;border:1px solid #c7ceca;background:#fff;border-radius:6px;margin:0}.wm-powder-guide-tile i{box-sizing:border-box;width:36px;height:36px;border:1px solid #737975;border-radius:4px;display:block}.wm-powder-guide-tile:is(button){cursor:pointer}.wm-powder-guide-tile[aria-pressed=true],.wm-powder-guide-tile:focus-visible{outline:2px solid #325d58;outline-offset:1px}.wm-powder-guide small{display:block;margin:.2rem 0 0;max-width:45ch;color:inherit}';
  document.head.append(style);
  var draw = function () {
   document.querySelectorAll(selectors).forEach(function (control) {
    var run = shades.get(control);
    if (run) run(); else mount(control);
   });
  };
  draw();
  document.addEventListener('change',function () { requestAnimationFrame(draw); });
  // Pergola/custom controls mount asynchronously. Ignore our own DOM writes.
  if (typeof MutationObserver !== 'undefined') new MutationObserver(function (records) {
   if (records.some(function(record) {
    return Array.from(record.addedNodes).some(function(node) {
     return node.nodeType === 1 && (node.matches(selectors) || node.querySelector(selectors));
    });
   })) draw();
  }).observe(document.body,{childList:true,subtree:true});
 }
 if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
