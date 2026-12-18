const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const quoteStore = require('../js/quote-store.js');
const script = fs.readFileSync('js/domal-weos-preview.js','utf8');

class El {
  constructor(value = '') { this.value = value; this.handlers = {}; this.children = []; this.hidden = false; }
  addEventListener(k, fn) { this.handlers[k] = fn; }
  removeAttribute(k) { delete this[k]; }
  replaceChildren() { this.children = []; }
  setAttribute(k,v) { this[k] = v; }
  append(...els) { this.children.push(...els); }
}
function fixture(isGuide = false, fourTrackBudget = false, useShade = false, failPreview = false) {
  const fields = {
    width: new El('1524'), height: new El('1219.2'), qty: new El('2'), market: new El('IN'),
    glass: new El('6mm_toughened'), finish: new El('black'), stack_side: new El('right')
  };
  fields.market.selectedOptions = [{textContent:'India · INR'}];
  fields.glass.selectedOptions = [{textContent:'6 mm clear toughened'}];
  fields.finish.selectedOptions = [{textContent:'Matte black'}];
  const selectors = {};
  ['form','img','[data-window-quote]','[data-add-estimate]','[data-package-amount]',
    '[data-market-amount]','[data-estimate-items]','[data-estimate-status]',
    '[data-estimate-quote]','.domal-live-status'].forEach(x => selectors[x] = new El());
  const form = selectors.form;
  form.elements = { namedItem:k => fields[k] };
  form.checkValidity = () => Number(fields.width.value) > 0;
  const root = new El();
  root.dataset = { page: fourTrackBudget ? '4-track-sliding-window-price' : isGuide ? undefined : 'domal-window-price',
    series:fourTrackBudget ? '4track_budget' : '27mm_domal', tracks:(isGuide || fourTrackBudget) ? '4':'2', quote:'https://wa.me/123?text=Fixture', productName:'Fixture Window' };
  root.querySelector = k => selectors[k]; root.querySelectorAll = () => []; root.closest=()=>null; root.id='domal-weos-preview';
  const data = {};
  quoteStore.__useMemoryBackend();
  quoteStore.__reset();
  quoteStore.add({ productName:'Existing pergola', exactAmount:8000, amount:'₹8,000' });
  const requests = [];
  const sandbox = {
    document: {getElementById:()=>isGuide?null:root,querySelector:()=>root,createElement:()=>new El(),addEventListener(){}},
    location:{origin:'https://woodenmax.in'},
    window:{WoodenMaxQuoteStore:quoteStore,addEventListener(){},woodenMaxWindowMarketAmount:async () => 'AED 99'},
    localStorage:{getItem:k=>data[k],setItem:(k,v)=>data[k]=v},
    URL:Object.assign(URL,{createObjectURL:()=>'blob:fixture',revokeObjectURL(){}}),
    fetch:async (url,o)=>{
      if (failPreview) throw new Error('fixture unavailable');
      const x=JSON.parse(o.body); requests.push(x);
      if (fourTrackBudget) return {ok:true,json:async()=>({
        product:'4track_budget',system:'sliding',widthMm:x.width,heightMm:x.height,quantity:x.qty,
        trackCount:4,glassShutters:4,meshShutters:0,glass:x.glass,finish:x.finish,
        priceBasis:'indicative',estimateMethod:'three_track_cost_reference',stackSide:x.stack_side,
        drawingBasis:'layout_only',previewSvg:`<svg data-weos-dimension-style="cad-arrows-v1" data-stack="${x.stack_side}"><text>PLAN</text></svg>`,
        priceBeforeGst:{lineTotal:x.glass==='8mm_toughened' ? 84114.70 : 80300.12}
      })};
      return {ok:true,json:async()=>({product:'27mm_domal',widthMm:x.width,heightMm:x.height,quantity:x.qty,trackCount:2,glassShutters:2,meshShutters:0,glass:x.glass,finish:x.finish,priceBasis:'indicative',previewSvg:'<svg><polygon points="1,1 2,2 3,3" fill="none" stroke="#111111"/><polygon fill="rgba(186, 214, 235, 0.28)" stroke="#111111"/></svg>',priceBeforeGst:{lineTotal:2500.26}})};
    },
    Blob, AbortController, Intl, Event, TextEncoder, btoa,
    setTimeout:(f,t)=>t===250?setTimeout(f,0):0, clearTimeout
  };
  let shade = null, callback;
  if (useShade) {
    vm.runInNewContext(fs.readFileSync('js/window-finish-swatches.js','utf8'),sandbox);
    sandbox.window.woodenMaxFinishPicker.mount = (form, anchor, fn) => {
      callback = fn;
      return {get: () => shade, set: () => { shade = null; }};
    };
  }
  if (failPreview) vm.runInNewContext(fs.readFileSync('js/window-layout-fast.js','utf8'),sandbox);
  vm.runInNewContext(script,sandbox);
  return { fields,selectors,form,requests,cart:quoteStore, setShade: x => { shade = x; callback(); } };
}
const tick = () => new Promise(r => setTimeout(r, 15));
test('verified per-package total is copied exactly; currency display never overwrites INR', async () => {
  const a=fixture();
  await tick();
  assert.match(a.selectors['[data-package-amount]'].textContent,/2,500\.26/);
  a.fields.market.value='AE';
  a.form.handlers.input({target:a.fields.market});
  await tick();
  assert.match(a.selectors['[data-market-amount]'].textContent,/AED 99/);
  a.selectors['[data-add-estimate]'].handlers.click();
  assert.equal(a.cart.list()[1].exactAmount,2500.26);
  assert.equal(a.cart.list()[0].exactAmount,8000);
  assert.match(a.cart.list()[1].weosWindow.drawing,/^data:image\/svg\+xml;base64,/);
  assert.equal(a.requests.length,1);
});
test('wood and unverified glass are saved as selected without leaking base price', async () => {
  const a=fixture();
  await tick();
  a.fields.glass.value='dgu_5_8_5'; a.fields.glass.selectedOptions=[{textContent:'DGU · request specification'}];
  a.fields.finish.value='teak'; a.fields.finish.selectedOptions=[{textContent:'Wood-grain teak'}];
  a.form.handlers.input({target:a.fields.glass});
  await tick();
  a.selectors['[data-add-estimate]'].handlers.click();
  const x=a.cart.list()[1];
  assert.equal(x.amount,'Price pending');
  assert.match(JSON.stringify(x.details),/DGU.*Wood-grain teak/);
  assert.match(a.selectors['[data-package-amount]'].textContent,/confirmation required/i);
  assert.equal(x.weosWindow.basis,'pending');
});
test('four-track request saves a draft without calling the old 2/3-track preview', () => {
  const a=fixture(true); a.selectors['[data-add-estimate]'].handlers.click();
  const x=a.cart.list()[1];
  assert.match(JSON.stringify(x.details),/4-track/); assert.equal(x.weosWindow.basis,'pending'); assert.equal(a.requests.length,0);
});

test('4-track budget and glass upgrade carry the independent four-shutter drawing', async () => {
  const a=fixture(false,true);
  await tick();
  assert.match(a.selectors['[data-package-amount]'].textContent,/80,300\.12/);
  assert.equal(a.requests[0].page,'4-track-sliding-window-price');
  a.fields.stack_side.value='left';
  a.fields.glass.value='8mm_toughened';
  a.fields.glass.selectedOptions=[{textContent:'8 mm clear toughened'}];
  a.form.handlers.input({target:a.fields.glass});
  await tick();
  a.selectors['[data-add-estimate]'].handlers.click();
  const x=a.cart.list()[1];
  assert.equal(x.exactAmount,84114.70);
  const svg=Buffer.from(x.weosWindow.drawing.split(',')[1],'base64').toString();
  assert.match(svg,/cad-arrows-v1/);
  assert.match(svg,/data-stack="left"/);
  assert.match(JSON.stringify(x.details),/75% of width/);
  assert.equal(x.weosWindow.selection.stackSide,'left');
  assert.equal(a.requests.at(-1).stack_side,'left');
  assert.match(JSON.stringify(x.details),/Estimate basis.*4-track budget.*layout only/);
  const calls=a.requests.length;
  a.fields.glass.value='dgu_5_8_5';
  a.fields.glass.selectedOptions=[{textContent:'DGU · custom quote'}];
  a.form.handlers.input({target:a.fields.glass});
  await tick();
  a.selectors['[data-add-estimate]'].handlers.click();
  assert.equal(a.requests.length,calls+1);
  assert.equal(a.requests.at(-1).glass,'6mm_toughened');
  assert.equal(a.cart.list()[2].exactAmount,0);
  assert.equal(a.cart.list()[2].weosWindow.basis,'pending');
  assert.match(a.cart.list()[2].weosWindow.drawing,/^data:image\/svg/);
});

test('heavier four-track glass saves the requested selection and layout with price pending', async () => {
  const a=fixture(false,true);
  await tick();
  for (const mm of [10,12]) {
    a.fields.glass.value=mm+'mm_toughened';
    a.fields.glass.selectedOptions=[{textContent:mm+' mm clear toughened'}];
    a.form.handlers.input({target:a.fields.glass});
    await tick();
    assert.equal(a.requests.at(-1).glass,'8mm_toughened');
    assert.equal(a.selectors['[data-add-estimate]'].disabled,false);
    a.selectors['[data-add-estimate]'].handlers.click();
    const item=a.cart.list().at(-1);
    assert.equal(item.weosWindow.selection.glass,mm+'mm_toughened');
    assert.equal(item.weosWindow.basis,'pending');
    assert.equal(item.amount,'Price pending');
    assert.match(item.weosWindow.drawing,/^data:image\/svg/);
    assert.ok(new URL(a.selectors['[data-window-quote]'].href).searchParams.get('text').includes(mm+' mm clear toughened'));
  }
});

test('catalogue finish is visible and saved but does not replace verified WEOS pricing', async () => {
  const a = fixture(false,false,true);
  await tick();
  assert.match(a.selectors['[data-package-amount]'].textContent,/2,500\.26/);
  a.setShade({id:'SDA53N__t',label:'SDA53N · Champagne (Champagne Beige) · Textured matt',hex:'#aca27d',texture:true});
  await tick();
  assert.match(a.selectors['[data-package-amount]'].textContent,/confirmation required/i);
  assert.equal(a.requests.at(-1).finish,'black');
  assert.equal(a.requests.at(-1).finishShade,undefined);
  a.selectors['[data-add-estimate]'].handlers.click();
  const x=a.cart.list()[1];
  assert.equal(x.exactAmount,0);
  assert.equal(x.weosWindow.basis,'pending');
  assert.equal(x.weosWindow.selection.finishShade,'SDA53N__t');
  assert.match(JSON.stringify(x.details),/SDA53N.*Textured matt/);
  const svg=Buffer.from(x.weosWindow.drawing.split(',')[1],'base64').toString();
  assert.match(svg,/^<svg><defs>/);
  assert.match(svg,/stroke="url\(#wmCatalogueGrain\)"/);
  assert.match(svg,/fill="rgba\(186, 214, 235, 0\.28\)" stroke="#111111"/);
  a.setShade(null);
  await tick();
  assert.match(a.selectors['[data-package-amount]'].textContent,/2,500\.26/);
});

test('fallback saves a newly generated drawing after the preview endpoint fails', async () => {
  const a=fixture(false,true,false,true);
  await tick();
  a.fields.width.value='1890';
  a.form.handlers.input({target:a.fields.width});
  await tick();
  assert.equal(a.selectors['[data-add-estimate]'].disabled,false);
  a.selectors['[data-add-estimate]'].handlers.click();
  const item=a.cart.list().at(-1);
  const svg=Buffer.from(item.weosWindow.drawing.split(',')[1],'base64').toString();
  assert.equal(item.weosWindow.selection.width,1890);
  assert.match(svg,/viewBox="-3 -3 286 186\.62"/);
  assert.equal(item.amount,'Price pending');
  assert.match(JSON.stringify(item.details),/Drawing note/);
});
