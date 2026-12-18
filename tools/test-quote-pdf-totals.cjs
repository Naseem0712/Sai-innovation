/* Run with node --test tools/test-quote-pdf-totals.cjs (Poppler's pdftotext required). */
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { join } = require('node:path');
const pdf = require('../js/vendor/pdf-lib-1.17.1.min.js');

function fixture () {
  const window = {};
  const source = readFileSync(join(__dirname, '../js/allukraft-quote-pdf.js'), 'utf8');
  const logo = readFileSync(join(__dirname, '../images/allukraft-quote-logo.png'));
  new Function('window', 'fetch', source)(window, async () => ({
    ok: true, arrayBuffer: async () => logo.buffer.slice(logo.byteOffset, logo.byteOffset + logo.byteLength)
  }));
  return window.AlluKraftQuotePdf;
}
async function renderBytes (lines, estimateOnly) {
  const result = await fixture().create({
    customer: { name: 'Demo Customer', address: 'Test Area', area: 'test area', district: 'Test City',
      city: 'Test City (123456)', pincode: '123456' },
    date: new Date('2026-12-11T06:00:00Z'),
    number: 'WMX/20261211/DEMO', lines, estimateOnly
  }, pdf);
  assert.equal(result.filename, 'Demo Customer - WMX-20261211-DEMO.pdf');
  return result.bytes;
}
async function render (lines, estimateOnly) {
  return execFileSync('pdftotext', ['-layout', '-', '-'], { input: Buffer.from(await renderBytes(lines, estimateOnly)), encoding: 'utf8' });
}
function line (name, amount, pending = false) {
  return { name, amount, pending, category: 'Aluminium Windows', qty: '1', area: '1000 × 900 mm',
    details: [{ label: 'Opening size', value: '1000 × 900 mm' }, { label: 'Quantity', value: '1' }] };
}
test('priced total including GST remains visible; no full total for unpriced configuration', async () => {
  const out = await render([line('Euro', 10624.29), line('3-track', 36337.68),
    line('4-track', 500, true), line('2-track', 27571.97)]);
  assert.match(out, /Subtotal for listed amounts before GST: INR 74,533\.94/);
  assert.match(out, /GST \(18%\): INR 13,416\.11/);
  assert.match(out, /Estimate incl\. GST for items with listed amounts: INR 87,950\.05/);
  assert.match(out, /Items marked Custom quotation will be priced separately/);
  assert.doesNotMatch(out, /Grand total incl\. GST, before applicable freight/);
  assert.match(out, /Project \/ Site: Test Area, Test City, 123456/);
  assert.doesNotMatch(out, /Test City \(123456\)|Quantity:\s*1|Area \/ Size:/);
  assert.equal((out.match(/Opening size:\s+1000/g) || []).length, 4);
});
test('fully priced estimate shows the normal grand total', async () => {
  const out = await render([line('Euro', 10624.29)]);
  assert.match(out, /Grand total incl\. GST, before applicable freight: INR 12,536\.66/);
  assert.doesNotMatch(out, /grand total: Pending/i);
});
test('all pending does not show a misleading zero total', async () => {
  const out = await render([line('4-track', 0, true)]);
  assert.match(out, /Items marked Custom quotation will be priced separately/);
  assert.doesNotMatch(out, /INR 0\.00/);
});

test('real opening area prints separately including extended quantity area', async () => {
  const row = {
    ...line('Euro casement', 21248.58),
    qty: '2', area: '609.6 × 1219.2 mm', openingWidthMm: 609.6, openingHeightMm: 1219.2,
    details: [{label:'Opening size',value:'609.6 × 1219.2 mm'}, {label:'Quantity',value:'2'}]
  };
  const out = await render([row]);
  assert.match(out, /Opening size:\s+609\.6 × 1219\.2 mm/);
  assert.match(out, /Area per window:\s+8\.00 sq ft/);
  assert.match(out, /Total area:\s+16\.00 sq ft/);
  assert.doesNotMatch(out, /Area \/ Size:|Quantity:/);
  assert.match(out, /AMOUNT: INR 21,248\.58/);
});

test('all-export quote keeps matching local currency and excludes installation terms and domestic GST', async () => {
  const exportRow = {...line('Export window', 10000),serviceScope:'supply_only',localQuote:{currency:'AED',amount:2210.53}};
  const out = await render([exportRow, exportRow]);
  assert.match(out, /AMOUNT: AED 2,210\.53/);
  assert.match(out, /Export supply subtotal: AED 4,421\.06/);
  assert.match(out, /Installation outside India is not provided/);
  assert.match(out, /do not provide site installation outside India/);
  assert.doesNotMatch(out, /GST \(18%\)|upon installation/);
});
test('domestic and export prices never pretend to share one purchase total', async () => {
  const out = await render([line('Domestic', 10000),{...line('Export', 9000),serviceScope:'supply_only',localQuote:{currency:'AED',amount:2010}}]);
  assert.match(out, /Domestic subtotal incl. GST, before freight: INR 11,800\.00/);
  assert.match(out, /Export supply subtotal, before delivery and duties: INR 9,000\.00/);
  assert.doesNotMatch(out, /Grand total incl. GST/);
});

test('first page describes actual selections and links all six WoodenMax product hubs', async () => {
  const slides = ['S29 2-Track', 'Domal 3-Track', 'Domal 2-Track', 'S29 4-Glass'].map((name, i) => ({
    ...line(name, 19500 + i * 100),
    details: [
      {label: 'Glass', value: '6 mm clear toughened'},
      {label: 'Profile series', value: i === 1 || i === 2 ? '27 mm Domal' : 'S29 Premium'},
      {label: 'Seals', value: 'EPDM gasket + Brush seal'},
      {label: 'Track section', value: '39.69 × 51.21 mm · wall 1.25 mm'},
      {label: 'Exterior finish', value: 'Matte black'}
    ]
  }));
  const row = {...line('Euro Casement', 10500), details: [
    {label: 'Glass', value: '10 mm clear toughened'}, {label: 'Profile series', value: '50 mm Euro'},
    {label: 'Outer frame', value: '46 × 50 mm · wall 1.5 mm'}
  ]};
  const bytes = await renderBytes([...slides, row, row, {...row, name:'40 mm Top-Hung'}]);
  const out = execFileSync('pdftotext', ['-layout', '-', '-'], { input: Buffer.from(bytes), encoding: 'utf8' });
  const first = out.split('\f')[0];
  for (const label of ['About AlluKraft', 'Explore our product range', 'Description of products',
    'Selected specifications (vary by item)', '6 mm clear toughened', '10 mm clear toughened',
    '27 mm Domal', 'S29 Premium', '50 mm Euro', '39.69 × 51.21 mm', 'EPDM gasket + Brush seal', 'Matte black']) {
    assert.ok(first.includes(label), label + ' missing from cover');
  }
  assert.equal(first.split('EPDM gasket + Brush seal').length, 2);
  assert.equal((out.match(/Item [1-7] \| /g) || []).length, 7);
  assert.match(out, /Grand total incl\. GST, before applicable freight/);
  const loaded = await pdf.PDFDocument.load(bytes);
  assert.equal(loaded.getPageCount(), 6);
  const entry = loaded.getPage(0).node.Annots();
  const urls = entry.asArray()
    .map(ref => loaded.context.lookup(ref).lookup(pdf.PDFName.of('A')).lookup(pdf.PDFName.of('URI')).decodeText());
  for (const hub of ['aluminium-windows', 'pergola', 'glass-railing', 'grills', 'metal-louvers', 'shower-partitions']) {
    assert.equal(urls.filter(url => url === 'https://woodenmax.in/products/' + hub).length, 1);
  }
  if (process.env.WM_QUOTE_TEST_PDF) require('node:fs').writeFileSync(process.env.WM_QUOTE_TEST_PDF, bytes);
});

test('cover does not claim accessories that are not in the estimate', async () => {
  const first = (await render([line('Fixed window', 8000)])).split('\f')[0];
  assert.match(first, /About AlluKraft/);
  assert.doesNotMatch(first, /EPDM|Brush seal|Selected specifications/);
});


test('window site-visit estimate shows GST but does not set a payment percentage',async()=>{
  const out=await render([line('2-track',23204.64)],true);
  assert.match(out,/GST \(18%\): INR 4,176\.84/);
  assert.match(out,/INR 27,381\.48/);
  assert.match(out,/not a request for payment/);
  assert.doesNotMatch(out,/50% advance|75% advance/);
});

test('pending iron design prints specs without workshop lengths or a zero amount', async () => {
  const row = {
    ...line('Pending folding gate', 9999, true),
    category: 'Iron Gates', isGate: true, pricePending: true, estimateAmount: 8888,
    openingWidthMm: 4877, openingHeightMm: 1829,
    details: [
      {label:'Estimated steel weight',value:'188 kg'},
      {label:'Outer frame',value:'50 × 50 × 3 mm'},
      {label:'Infill section dimensions',value:'25 × 50 × 1.5 mm'},
      {label:'Cutting plan',value:'SECRET-BOARD-LENGTH'},
      {label:'Infill 25 × 50 × 1.5 mm',value:'12 pc × 1680 mm'},
      {label:'Glass cut sizes',value:'SECRET-GLASS-LENGTH'}
    ]
  };
  const out=await render([row,line('Priced gate',10000)],true);
  for(const s of ['4877','PRICE PENDING','188 kg','50 × 50 × 3 mm','25 × 50 × 1.5 mm','Subtotal for listed amounts before GST: INR 10,000.00']) assert.ok(out.includes(s),s);
  assert.doesNotMatch(out,/SECRET|Cutting plan|1680|INR 8,888|INR 9,999|Grand total incl/);
});
