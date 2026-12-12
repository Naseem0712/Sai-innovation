const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {test}=require('node:test');

const source=readFileSync(join(__dirname,'../js/calculator-mobile-ux.js'),'utf8');
const start=source.indexOf(' function domesticOrderEstimate (cart)');
const end=source.indexOf(' function renderSheet ()',start);
assert.ok(start>=0 && end>start);
const render=new Function(source.slice(start,end)+`
 const escapeHtml=String,fmtINR=amount=>'₹'+amount.toFixed(2),windowEstimateMoney=fmtINR;
 const displayProductName=item=>item.name,cartItemQtyLabel=item=>item.qty;
 const itemIndicativeAmount=()=>0, itemAmountLabel=item=>item.amount;
 const quoteLocalSummary=()=>null, readLead=()=>({city:'Hyderabad',pincode:'500001'});
 const hasWeosWindow=cart=>cart.some(item=>item.weosWindow);
 const hasWeosPending=cart=>cart.some(item=>item.weosWindow?.basis==='pending');
 const isCartAllMirror=cart=>cart.every(item=>item.category==='Mirror Profiles');
 const isCartMixed=cart=>cart.some(item=>item.category==='Mirror Profiles')&&!isCartAllMirror(cart);
 const cartGrandTotal=cart=>({exact:cart.reduce((n,item)=>n+(item.exactAmount||0),0)});
 const location={hostname:'fixture.pages.dev'};
 const window={get WOODENMAX_WINDOW_TEST_API(){return globalThis.__wmTestEndpoint;}};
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
test('indicative, custom, mixed mirror/window or export quotes are not payable, or labelled as a domestic total',()=>{
 for(const rows of [
   [{...windowItem,weosWindow:{basis:'pending'}}],
   [{...windowItem,weosWindow:{basis:'indicative'}}],
   [{...windowItem,weosWindow:{basis:'verified',serviceScope:'supply_only'}}],
   [windowItem,mirror],
 ]){
  assert.equal(render.domesticOrderEstimate(rows),null);
  const html=render.buildCartActionsHtml(rows);
  assert.match(html,/data-cart-action="request-order"/);
  assert.doesNotMatch(html,/data-cart-action="book-order"/);
 }
});
test('existing mirror-only payment path remains available',()=>{
 const html=render.buildCartActionsHtml([mirror]);
 assert.match(html,/data-cart-action="book-order" data-pay-choice="mirror_full"/);
 assert.doesNotMatch(html,/data-cart-action="request-order"/);
});

test('window cart offers payment information before connection and exactly one WhatsApp order action',()=>{
 for (const cart of [[windowItem],[windowItem,mirror],[{...windowItem,weosWindow:{basis:'indicative'}}],[{...windowItem,weosWindow:null}]]) {
  const html=render.buildCartActionsHtml(cart);
  assert.match(html,/data-cart-action="payment-options" aria-expanded="false" aria-controls="cartPaymentOptions"/);
  assert.match(html,/id="cartPaymentOptions" class="cart-order-note" hidden/);
  assert.match(html,/Online payment is not available/);
  assert.equal((html.match(/data-cart-action="request-order"/g)||[]).length,1);
  assert.doesNotMatch(html,/data-cart-action="share-whatsapp"|data-cart-action="book-order"/);
  assert.match(html,/data-cart-action="export-pdf"/);
  assert.match(html,/data-cart-action="share-email"/);
 }
});
test('other request-only carts have one WhatsApp action and mirror sharing remains available',()=>{
 const rated={category:'Pergola',qty:1,exactAmount:3000};
 assert.equal((render.buildCartActionsHtml([rated]).match(/data-cart-action="request-order"/g)||[]).length,1);
 assert.doesNotMatch(render.buildCartActionsHtml([rated]),/data-cart-action="share-whatsapp"|data-cart-action="payment-options"/);
 assert.match(render.buildCartActionsHtml([mirror]),/data-cart-action="share-whatsapp"/);
});

test('payment details are visible across previews, while test payments need the explicit sandbox endpoint',()=>{
 assert.doesNotMatch(render.buildCartActionsHtml([windowItem]),/Pay Estimate \(test\)/);
 globalThis.__wmTestEndpoint='https://sandbox.workers.dev';
 try {
   assert.match(render.buildCartActionsHtml([windowItem]),/Pay Estimate \(test\)/);
   assert.doesNotMatch(render.buildCartActionsHtml([windowItem,mirror]),/Pay Estimate \(test\)/);
 } finally { delete globalThis.__wmTestEndpoint; }
});
