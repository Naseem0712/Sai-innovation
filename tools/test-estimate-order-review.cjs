const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {test}=require('node:test');

const source=readFileSync(join(__dirname,'../js/calculator-mobile-ux.js'),'utf8');
const start=source.indexOf(' function windowEstimateCart (cart)');
const end=source.indexOf(' function renderSheet ()',start);
assert.ok(start>=0 && end>start);
const render=new Function(source.slice(start,end)+`
 const escapeHtml=String,fmtINR=amount=>'₹'+amount.toFixed(2),windowEstimateMoney=fmtINR;
 const displayProductName=item=>item.name,cartItemQtyLabel=item=>item.qty;
 const itemIndicativeAmount=item=>item.weosWindow?.basis==='pending'?item.budget||0:0, itemAmountLabel=item=>item.amount;
 const itemExactAmount=item=>item.weosWindow?.basis==='pending'?0:item.exactAmount||0;
 const localWindowAmount=item=>item.weosWindow?.localQuote||null;
 const quoteLocalSummary=()=>null, readLead=()=>({city:'Hyderabad',pincode:'500001'});
 const hasWeosWindow=cart=>cart.some(item=>item.weosWindow);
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
