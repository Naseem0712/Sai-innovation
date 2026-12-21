const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {test}=require('node:test');

const source=readFileSync(join(__dirname,'../js/calculator-mobile-ux.js'),'utf8');
const start=source.indexOf(' function hasGateEstimate (cart)');
const end=source.indexOf(' function renderSheet ()',start);
assert.ok(start>=0 && end>start);
const detailStart=source.indexOf(' function customerQuoteDetails ');
const detailEnd=source.indexOf(' function quoteEmailItemRows ',detailStart);
const render=new Function(source.slice(detailStart,detailEnd)+source.slice(start,end)+`
 const escapeHtml=String,fmtINR=amount=>'₹'+amount.toFixed(2),windowEstimateMoney=fmtINR;
 const displayProductName=item=>item.name,cartItemQtyLabel=item=>item.qty;
 const itemIndicativeAmount=item=>item.weosWindow?.basis==='pending'?item.budget||0:0, itemAmountLabel=item=>item.amount;
 const itemExactAmount=item=>item.weosWindow?.basis==='pending'?0:item.exactAmount||0;
 const localWindowAmount=item=>item.weosWindow?.localQuote||null;
 const quoteLocalSummary=()=>null, readLead=()=>({city:'Hyderabad',pincode:'500001'});
 const hasWeosWindow=cart=>cart.some(item=>item.weosWindow);
 const isExplicitPricePending=item=>item.exactAmount==null && !!item.telescopicEstimate;
 const canPayFull=cart=>isCartAllMirror(cart);
 const fullPaymentMode=()=> 'mirror_full';
 const hasWeosPending=cart=>cart.some(item=>item.weosWindow?.basis==='pending');
 const isCartAllMirror=cart=>cart.every(item=>item.category==='Mirror Profiles');
 const isCartMixed=cart=>cart.some(item=>item.category==='Mirror Profiles')&&!isCartAllMirror(cart);
 const cartGrandTotal=cart=>({exact:cart.reduce((n,item)=>n+(item.exactAmount||0),0)});
 const UI={addMore:'Add configuration'};
 return {domesticOrderEstimate,buildOrderReviewText,buildCartActionsHtml};
`)();

const windowItem={name:'50 mm Euro Casement Window',category:'Aluminium Windows',qty:2,area:'609.6 × 1219.2 mm',
 amount:'₹21,143.08',exactAmount:21143.08, details:[{label:'Glass',value:'6 mm clear toughened'}],
 weosWindow:{basis:'verified',serviceScope:'supply_installation'}};
const mirror={name:'LED mirror',category:'Mirror Profiles',qty:1,exactAmount:5000};
test('verified domestic quote includes exact GST estimate and sends order details without enabling payment',()=>{
 const totals=render.domesticOrderEstimate([windowItem]);
 assert.deepEqual(totals,{subtotalPaise:2114308,gstPaise:380575,totalPaise:2494883});
 const html=render.buildCartActionsHtml([windowItem]);
 assert.match(html,/data-cart-action="request-order"/);
 assert.doesNotMatch(html,/data-cart-action="book-order"/);
 const text=render.buildOrderReviewText([windowItem]);
 assert.match(text,/Qty 2/);
 assert.match(text,/6 mm clear toughened/);
 assert.match(text,/before freight\): ₹24948\.83/);
});
test('Indian priced estimates show GST, including indicative budgets, without enabling payment',()=>{
 const indicative={...windowItem,exactAmount:23204.64,weosWindow:{basis:'indicative',selection:{market:'IN'}}};
 assert.deepEqual(render.domesticOrderEstimate([indicative]),{subtotalPaise:2320464,gstPaise:417684,totalPaise:2738148});
 const unpriced={...windowItem,weosWindow:{basis:'pending'}};
 assert.equal(render.domesticOrderEstimate([unpriced]),null);
 assert.equal(render.domesticOrderEstimate([indicative,unpriced]).hasUnpriced,true);
 assert.equal(render.domesticOrderEstimate([{...unpriced,budget:65000}]).totalPaise,7670000);
 const exported={...indicative,weosWindow:{basis:'indicative',selection:{market:'US'}}};
 assert.equal(render.domesticOrderEstimate([exported]),null);
 assert.equal(render.domesticOrderEstimate([{...indicative,weosWindow:{basis:'indicative',serviceScope:'supply_only'}}]),null);
 assert.equal(render.domesticOrderEstimate([indicative,mirror]).totalPaise,3328148);
});
test('existing mirror-only payment path remains available',()=>{
 const html=render.buildCartActionsHtml([mirror]);
 assert.match(html,/data-cart-action="book-order" data-pay-choice="mirror_full"/);
 assert.doesNotMatch(html,/data-cart-action="request-order"/);
});

test('window cart has one site-visit request, no payments, and a PDF share action',()=>{
 for (const cart of [[windowItem],[windowItem,mirror],[{...windowItem,weosWindow:{basis:'indicative'}}],[{...windowItem,weosWindow:null}]]) {
  const html=render.buildCartActionsHtml(cart);
  assert.equal((html.match(/data-cart-action="request-order"/g)||[]).length,1);
  assert.match(html,/Site Visit on WhatsApp/);
  assert.doesNotMatch(html,/data-cart-action="share-whatsapp"|data-cart-action="book-order"|payment-options|Pay Estimate/);
  assert.match(html,/data-cart-action="export-pdf"/);
  assert.match(html,/Share PDF/);
 }
});
test('other request-only carts have one WhatsApp action and mirror sharing remains available',()=>{
 const rated={category:'Pergola',qty:1,exactAmount:3000};
 assert.equal((render.buildCartActionsHtml([rated]).match(/data-cart-action="request-order"/g)||[]).length,1);
 assert.doesNotMatch(render.buildCartActionsHtml([rated]),/data-cart-action="share-whatsapp"|data-cart-action="payment-options"/);
 assert.match(render.buildCartActionsHtml([mirror]),/data-cart-action="share-whatsapp"/);
});

test('Save and Share use identical PDF bytes from one generated estimate',async()=>{
 const start=source.indexOf(' function openQuoteDownload ');
 const end=source.indexOf(' function downloadProjectQuote ',start);
 const events={},children=[],anchor={addEventListener(){},focus(){}};
 const dialog={style:{},setAttribute(){},querySelector(sel){return sel==='[data-pdf-download]'?anchor:{addEventListener(){}};},
  appendChild(x){children.push(x);},addEventListener(){},showModal(){}};
 const doc={body:{appendChild(){}},createElement(tag){return tag==='dialog'?dialog:
  {style:{},addEventListener(name,fn){events[name]=fn;}};}};
 let download,shared;
 const url={createObjectURL(blob){download=blob;return 'blob:test';}};
 const nav={canShare:()=>true,share:async data=>{shared=data.files[0];}};
 const open=new Function('document','URL','navigator',source.slice(start,end)+'\n return openQuoteDownload;')(doc,url,nav);
 open({bytes:new Uint8Array([37,80,68,70]),filename:'Naseem-WMX-1.pdf'},()=>{},true);
 assert.equal(children[0].textContent,'Share same PDF');
 events.click();
 assert.equal(shared.name,anchor.download);
 assert.deepEqual(await shared.arrayBuffer(),await download.arrayBuffer());
 assert.match(children[1].textContent,/same file to WoodenMax/);
});

test('WhatsApp uses exact saved telescopic opening, design, scope and public PDF specs',()=>{
 const item={name:'3-Panel Telescopic Glass Partition', qty:1, area:'55.12 sq ft per opening · 55.12 sq ft total',
 amount:'₹82,964.80 · Estimate', exactAmount:82964.8,
 telescopicEstimate:{widthMm:2100,heightMm:2438, selection:{stackSide:'right',configuration:'1+2',serviceArea:'outside_telangana'},details:[{label:'Panel operation',value:'Soft-close sliding'},{label:'Glass',value:'Old copy to ignore'}]},
 details:[{label:'Opening',value:'2100 × 2438 mm'},{label:'Layout',value:'1+2 · Vertical Fluted'},
 {label:'System',value:'Imported 16 × 45 mm telescopic system'}, {label:'Finish',value:'Brushed Gold'},
 {label:'Glass',value:'8 mm Clear Fluted'}, {label:'Track & fixing depth',value:'3 tracks · 130 mm'}, 
 {label:'Hardware',value:'Top-roller soft close'}, {label:'Estimated weight',value:'107.3 kg'},
 {label:'Service',value:'Supply only'}, {label:'Fitting',value:'Not included'},
 {label:'Cutting list',value:'PRIVATE CUTTING'},{label:'Margin',value:'PRIVATE MARGIN'},{label:'Internal note',value:'PRIVATE NOTE'}]};
 const text=render.buildOrderReviewText([item]);
 for(const fragment of ['Opening (W × H): 2100 × 2438 mm','55.12 sq ft per opening','Layout: 1+2 · Vertical Fluted','System: Imported 16 × 45 mm','Finish: Brushed Gold','Glass: 8 mm Clear Fluted','Track & fixing depth: 3 tracks · 130 mm','Hardware: Top-roller soft close','Estimated weight: 107.3 kg','Service: Supply only','Fitting: Not included','Stack side: Right','Panel operation: Soft-close sliding','Qty 1','₹82,964.80','before GST']) assert.ok(text.includes(fragment),fragment);
 assert.doesNotMatch(text,/PRIVATE|Opening: 2100|Old copy to ignore/);
 assert.equal((text.match(/2100 × 2438 mm/g)||[]).length,1);
 const old={...item,telescopicEstimate:{selection:{configuration:'2+2',stackSide:'right'}},exactAmount:null,amount:'Price pending',details:[{label:'Opening',value:'2900 × 2100 mm'},{label:'Layout',value:'2+2 · Clear'}]};
 const legacy=render.buildOrderReviewText([old]);
 assert.match(legacy,/Opening: 2900 × 2100 mm/);
 assert.match(legacy,/Centre opening/);
 assert.doesNotMatch(legacy,/2100 × 2438 mm|₹0/);
});
test('long WhatsApp drafts preserve every byte without making a partial URL',()=>{
 const i=source.indexOf(' function openEstimateWhatsApp '), j=source.indexOf(' function shareCartWhatsApp ',i);
 assert.ok(i>=0 && j>i);
 let opened=null,appended=null;
 const controls=Object.fromEntries(['textarea','[data-open-wa]','[data-copy-quote]','[data-close-quote]','[role="status"]'].map(k=>[k,{addEventListener(){}}]));
 const dialog={style:{},setAttribute(){},querySelector:k=>controls[k],addEventListener(){},showModal(){}};
 const open=new Function('window','document','navigator',source.slice(i,j)+'\nreturn openEstimateWhatsApp;')(
   {open:u=>opened=u},{getElementById:()=>null,createElement:()=>dialog,body:{appendChild:d=>appended=d}},{});
 assert.equal(open('Glass: 8 mm', '91'),true);
 assert.equal(new URL(opened).searchParams.get('text'),'Glass: 8 mm');
 opened=null;
 const full='Exact selected glass · '.repeat(500)+'LAST PANEL';
 assert.equal(open(full,'91'),false);
 assert.equal(opened,null);
 assert.equal(appended,dialog);
 assert.equal(controls.textarea.value,full);
 assert.equal(controls['[data-open-wa]'].href,'https://wa.me/91');
});
