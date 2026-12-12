import './test-window-estimate-receipts.mjs';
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

test('sandbox charges exactly the amount explicitly accepted and verifies captured test funds without fulfilment', async () => {
 const {testWindowPayment}=await import('../worker/window-payment-test.js');
 const {hmacSha256Hex}=await import('../worker/http.js');
 const env={...enabled,WINDOW_CHECKOUT_SANDBOX:'1',WINDOW_TEST_RAZORPAY_KEY_ID:'rzp_test_fixture',
  WINDOW_TEST_RAZORPAY_KEY_SECRET:'synthetic-secret',WINDOW_TEST_CHECKOUT_SIGNING_SECRET:'test-signing-key-'.repeat(3)};
 const quote=await testWindowPayment('quote',input,env,{priceRequest:pricing()});
 assert.equal(quote.testOnly,true);
 assert.equal(quote.totalPaise,1397442);
 const notCalled=()=>assert.fail('No provider order before the displayed total is accepted');
 await assert.rejects(testWindowPayment('order',{testQuote:quote.testQuote,acceptedPaise:quote.totalPaise-1},env,{request:notCalled}));
 await assert.rejects(testWindowPayment('order',{testQuote:quote.testQuote,acceptedPaise:quote.totalPaise},
  {...env,RAZORPAY_KEY_ID:'rzp_live_fixture'},{request:notCalled}));

 const order=await testWindowPayment('order',{testQuote:quote.testQuote,acceptedPaise:quote.totalPaise},env,{
   request:async(url,opts)=>{
    assert.equal(url,'https://api.razorpay.com/v1/orders');
    assert.equal(JSON.parse(opts.body).amount,quote.totalPaise);
    return Response.json({id:'order_fixture',amount:quote.totalPaise,currency:'INR'});
   }
 });
 assert.equal(order.amountPaise,quote.totalPaise);
 const fields={proof:order.proof,razorpay_payment_id:'pay_fixture',razorpay_order_id:order.orderId,
   razorpay_signature:await hmacSha256Hex(env.WINDOW_TEST_RAZORPAY_KEY_SECRET,order.orderId+'|pay_fixture')};
 const captured={id:'pay_fixture',order_id:order.orderId,status:'captured',amount:quote.totalPaise,currency:'INR'};
 const receipt=await testWindowPayment('verify',fields,env,{request:async url=>{
  assert.equal(url,'https://api.razorpay.com/v1/payments/pay_fixture');
  return Response.json(captured);
 }});
 assert.deepEqual(receipt,{testOnly:true,verified:true,amountPaise:quote.totalPaise,currency:'INR'});
 await assert.rejects(testWindowPayment('verify',fields,env,{request:async()=>Response.json({...captured,status:'authorized'})}));
});

test('Git preview smoke mode exposes only health even with test flags or legacy credentials', async () => {
 const env={...enabled,WINDOW_CHECKOUT_SMOKE_ONLY:'1',WINDOW_TEST_CHECKOUT_ENABLED:'1',
   RAZORPAY_KEY_ID:'rzp_live_fixture',RAZORPAY_KEY_SECRET:'unused'};
 const get=(path)=>worker.fetch(new Request('https://preview.invalid'+path),env,{});
 const health=await get('/health');
 assert.equal(health.status,200);
 assert.deepEqual(await health.json(),{ok:true,mode:'preview-smoke',paymentsEnabled:false});
 assert.equal((await get('/api/quote/fixture')).status,404);
 for (const path of ['/api/quote','/api/create-order','/api/razorpay-webhook','/api/window-checkout/review','/api/window-checkout/test/order']) {
   const response=await worker.fetch(new Request('https://preview.invalid'+path,{method:'POST'}),env,{});
   assert.equal(response.status,404);
 }
 await worker.scheduled({},env,{waitUntil(){assert.fail('Preview cannot schedule email work');}});
});

test('75% is rounded once; remainder and manually entered payments never exceed the quote', async () => {
 const {windowPaymentTerms,windowPayNow}=await import('../worker/window-payment-terms.js');
 const terms=windowPaymentTerms(1397442);
 assert.deepEqual(terms,{advancePaise:1048082,beforeDeliveryPaise:349360,advanceDuePaise:1048082,outstandingPaise:1397442});
 assert.equal(windowPayNow(terms,'advance'),1048082);
 assert.equal(windowPayNow(terms,'full'),1397442);
 assert.equal(windowPayNow(terms,'other',500000),500000);
 assert.equal(windowPaymentTerms(1397442,500000).advanceDuePaise,548082);
 const afterAdvance=windowPaymentTerms(1397442,1048082);
 assert.equal(afterAdvance.advanceDuePaise,0);
 assert.equal(windowPayNow(afterAdvance,'full'),349360);
 for(const bad of [0,-1,NaN,100.1,1397443,1397441]) {
  assert.throws(()=>windowPayNow(terms,'other',bad),RangeError);
 }
 assert.throws(()=>windowPayNow(terms,'unsupported',500000),RangeError);
});
test('test gateway receives only the chosen advance or custom amount calculated from the sealed quote', async () => {
 const {testWindowPayment}=await import('../worker/window-payment-test.js');
 const env={...enabled,WINDOW_CHECKOUT_SANDBOX:'1',WINDOW_TEST_RAZORPAY_KEY_ID:'rzp_test_fixture',
  WINDOW_TEST_RAZORPAY_KEY_SECRET:'synthetic-secret',WINDOW_TEST_CHECKOUT_SIGNING_SECRET:'test-signing-key-'.repeat(3)};
 const quote=await testWindowPayment('quote',input,env,{priceRequest:pricing()});
 const verifyRequest=(expected)=>async (_url, opts)=>{
  assert.equal(JSON.parse(opts.body).amount,expected);
  return Response.json({id:'order_fixture',amount:expected,currency:'INR'});
 };
 const a=await testWindowPayment('order',{testQuote:quote.testQuote,choice:'advance',acceptedPaise:quote.advancePaise},env,{request:verifyRequest(1048082)});
 assert.equal(a.amountPaise,1048082);
 const b=await testWindowPayment('order',{testQuote:quote.testQuote,choice:'other',customPaise:500000,acceptedPaise:500000},env,{request:verifyRequest(500000)});
 assert.equal(b.amountPaise,500000);
 const never=()=>assert.fail('Do not create a gateway order for an invalid amount');
 await assert.rejects(testWindowPayment('order',{testQuote:quote.testQuote,choice:'advance',acceptedPaise:500000},env,{request:never}));
 await assert.rejects(testWindowPayment('order',{testQuote:quote.testQuote,choice:'other',customPaise:1400000,acceptedPaise:1400000},env,{request:never}));
});

test('hosted estimate payment opens only a verified Razorpay test link and checks capture without an embedded checkout', async () => {
 const {testWindowPayment}=await import('../worker/window-payment-test.js');
 const env={...enabled,WINDOW_CHECKOUT_SANDBOX:'1',WINDOW_TEST_RAZORPAY_KEY_ID:'rzp_test_fixture',
  WINDOW_TEST_RAZORPAY_KEY_SECRET:'synthetic-secret',WINDOW_TEST_CHECKOUT_SIGNING_SECRET:'test-signing-key-'.repeat(3)};
 const quote=await testWindowPayment('quote',input,env,{priceRequest:pricing()});
 const amount=quote.advancePaise;
 let link;
 const fake=(short_url)=>async (url,opts)=>{
  assert.equal(url,'https://api.razorpay.com/v1/payment_links');
  const data=JSON.parse(opts.body);
  assert.equal(data.amount,amount);
  assert.equal(data.accept_partial,false);
  assert.deepEqual(data.notify,{email:false,sms:false});
  link={id:'plink_fixture',reference_id:data.reference_id,amount,currency:'INR',short_url,status:'created'};
  return Response.json(link);
 };
 const choice={testQuote:quote.testQuote,choice:'advance',acceptedPaise:amount};
 await assert.rejects(testWindowPayment('link',choice,env,{request:fake('https://example.invalid/pay')}));
 await assert.rejects(testWindowPayment('link',{...choice,acceptedPaise:100},env,{request:()=>assert.fail('Invalid total must not open a link')}));
 const result=await testWindowPayment('link',choice,env,{request:fake('https://rzp.io/i/test-fixture')});
 const status={proof:result.proof};
 assert.deepEqual(await testWindowPayment('link-status',status,env,{request:async()=>Response.json(link)}),{testOnly:true,verified:false});
 const capture={id:'pay_fixture',order_id:'order_fixture',amount,status:'captured',currency:'INR',amount_refunded:0};
 const payment=async (url,patch={})=>{
  if (url.endsWith('/payment_links/plink_fixture')) return Response.json({...link,status:'paid',amount_paid:amount,
   order_id:'order_fixture',payments:[{payment_id:capture.id,amount,status:'captured'}]});
  assert.equal(url,'https://api.razorpay.com/v1/payments/pay_fixture');
  return Response.json({...capture,...patch});
 };
 assert.deepEqual(await testWindowPayment('link-status',status,env,{request:payment}),{
   testOnly:true,verified:true,currency:'INR',paymentId:'pay_fixture',amountPaise:1048082,
   quoteTotalPaise:1397442,advanceDuePaise:0,balancePaise:349360
 });
 await assert.rejects(testWindowPayment('link-status',status,env,{request:url=>payment(url,{amount_refunded:100})}));
 await assert.rejects(testWindowPayment('link-status',status,env,{request:url=>payment(url,{order_id:'order_wrong'})}));
});
