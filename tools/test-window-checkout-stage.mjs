import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../worker/index.js';
import {checkWindowCheckout} from '../worker/window-checkout.js';

const enabled = {WINDOW_CHECKOUT_REVIEW_ENABLED:'1',
  WINDOW_DELIVERY_QUOTES_JSON:JSON.stringify({'500001':{scope:'supply_installation',freightTotalPaise:150000}})};
const selection={width:609.6,height:1219.2,qty:1,market:'IN',opening:'side_hung_left',
  extras:'none',glass:'6mm_toughened',finish:'black',series:'50mm_casement_prestige'};
const item={productId:selection.series,qty:1,exactAmount:10571.54,
  weosWindow:{page:'system-casement-window-price',basis:'verified',serviceScope:'supply_installation',selection}};
const offer={product:item.productId,market:'IN',serviceScope:'supply_installation',priceBasis:'verified',
  widthMm:selection.width,heightMm:selection.height,quantity:1,opening:selection.opening,
  glass:selection.glass,finish:selection.finish,priceBeforeGst:{lineTotal:10571.54}};
const input={pincode:'500001',items:[item]};
function pricing(patch={}){
 return async (url,options)=>{
   assert.equal(url,'https://weos.allukraft.com/api/public/woodenmax/window-preview');
   assert.equal(JSON.parse(options.body).opening,selection.opening);
   return Response.json({...offer,...patch});
 };
}

test('confirmed area and exact WEOS configuration show GST and freight; no payment starts', async () => {
 const r=await checkWindowCheckout(input,enabled,pricing());
 assert.deepEqual(r,{status:'estimate_checked',canPay:false,currency:'INR',
  subtotalPaise:1057154,gstPaise:190288,freightPaise:150000,totalPaise:1397442,lineAmountsPaise:[1057154]});
});
test('rechecked price change is shown, never paid silently', async () => {
 const r=await checkWindowCheckout(input,enabled,pricing({priceBeforeGst:{lineTotal:11000}}));
 assert.equal(r.status,'price_updated');
 assert.equal(r.canPay,false);
 assert.equal(r.totalPaise,1448000);
});
test('unconfigured Worker, non-covered PIN, export and indicative lines fail closed', async () => {
 const unexpected=()=>{throw new Error('No provider call should be made')};
 assert.equal((await checkWindowCheckout(input,{},unexpected)).reason,'checkout_not_open');
 assert.equal((await checkWindowCheckout({...input,pincode:'110001'},enabled,unexpected)).reason,'delivery_needs_confirmation');
 for (const change of [{basis:'indicative'},{serviceScope:'supply_only'},{selection:{...selection,extras:'vent'}}]) {
   const r=await checkWindowCheckout({...input,items:[{...item,weosWindow:{...item.weosWindow,...change}}]},enabled,unexpected);
   assert.equal(r.reason,'configuration_needs_confirmation');
   assert.equal(r.canPay,false);
 }
});
test('different layout or glass from WEOS cannot become payable',async()=>{
 for (const differences of [{opening:'fixed'},{glass:'8mm_toughened'},{priceBasis:'indicative'},{heightMm:2000}]) {
  const r=await checkWindowCheckout(input,enabled,pricing(differences));
  assert.equal(r.reason,'configuration_needs_confirmation');
  assert.equal(r.canPay,false);
 }
});
test('Worker entry returns closed review by default without D1 or Razorpay',async()=>{
 const response=await worker.fetch(new Request('https://test.invalid/api/window-checkout/review',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)
 }),{},{});
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{status:'manual_review',reason:'checkout_not_open',canPay:false});
});

test('legacy charge path rejects a window quote instead of opening payment at pre-GST value',async()=>{
 const db={prepare(sql){
   assert.match(sql,/SELECT \* FROM quotes/);
   return {bind(){return {first:async()=>({id:'fixture',items_json:JSON.stringify([item]),customer_json:'{}'})}}};
 }};
 const response=await worker.fetch(new Request('https://test.invalid/api/create-order',{
   method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({quote_id:'fixture',purpose:'order_full_pay'})
 }),{DB:db},{});
 assert.equal(response.status,409);
 assert.equal((await response.json()).code,'WINDOW_ORDER_REVIEW_REQUIRED');
});
