/** Isolated Razorpay sandbox rehearsal. No live orders, D1 writes or mail.
 * Keep this module in the preview build; actual activation also requires its test-only flags.
 */
import { hmacSha256Hex, timingSafeEqual, workerErr } from './http.js';
import { checkWindowCheckout } from './window-checkout.js';
import { windowPaymentTerms, windowPayNow } from './window-payment-terms.js';

const TTL = 15 * 60 * 1000;
const API = 'https://api.razorpay.com/v1';
const ref = /^[A-Za-z0-9_]{5,90}$/;

function configuration (env) {
  const key = String(env.WINDOW_TEST_RAZORPAY_KEY_ID || '');
  const secret = String(env.WINDOW_TEST_RAZORPAY_KEY_SECRET || '');
  const signer = String(env.WINDOW_TEST_CHECKOUT_SIGNING_SECRET || '');
  if (env.WINDOW_CHECKOUT_SANDBOX !== '1' || !key.startsWith('rzp_test_') ||
    String(env.RAZORPAY_KEY_ID || '') !== '' || !secret || signer.length < 32) {
    throw workerErr('Window test checkout is not enabled in an isolated test Worker.', 'VALIDATION');
  }
  return {key,secret,signer};
}

async function seal (config, data) {
  const payload = btoa(JSON.stringify({...data,expires:Date.now()+TTL}));
  return payload + '.' + await hmacSha256Hex(config.signer,payload);
}
async function unseal (config, token, stage) {
  try {
    const bits = String(token || '').split('.');
    if (bits.length !== 2 || bits[0].length > 1000 || !/^[0-9a-f]{64}$/.test(bits[1]) ||
      !timingSafeEqual(await hmacSha256Hex(config.signer,bits[0]),bits[1])) throw Error();
    const data = JSON.parse(atob(bits[0]));
    if (data.stage !== stage || data.expires <= Date.now() ||
      !Number.isSafeInteger(data.amount) || data.amount < 100) throw Error();
    return data;
  } catch { throw workerErr('Test quote expired or invalid. Check the total again.', 'VALIDATION'); }
}

async function razorpay (config, request, path, payload) {
  const rsp = await request(API + path, {
    method:payload ? 'POST' : 'GET', redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Basic '+btoa(config.key+':'+config.secret),'Content-Type':'application/json'},
    ...(payload ? {body:JSON.stringify(payload)} : {}),
  });
  if (!rsp.ok) throw workerErr('Razorpay test request could not be completed.', 'RAZORPAY');
  return rsp.json();
}

export async function testWindowPayment (endpoint, input, env, deps = {}) {
  const config = configuration(env);
  const request = deps.request || fetch;
  if (endpoint === 'quote') {
    const quote = await checkWindowCheckout(input,env,deps.priceRequest);
    // A changed price is not silently accepted: review updates the displayed
    // amount first, then a second, explicit click is required to create an order.
    if (!['estimate_checked','price_updated'].includes(quote.status)) return quote;
    return {...quote, ...windowPaymentTerms(quote.totalPaise), canPay:true, testOnly:true,
      testQuote:await seal(config,{stage:'quote',amount:quote.totalPaise,receipt:'test_wm_'+crypto.randomUUID().slice(0,24)})};
  }
  if (endpoint === 'order') {
    const quote = await unseal(config,input?.testQuote,'quote');
    const choice = input?.choice ?? 'full';
    let amount;
    try { amount = windowPayNow(windowPaymentTerms(quote.amount),choice,input?.customPaise); }
    catch (err) { throw workerErr(err.message,'VALIDATION'); }
    if (input?.acceptedPaise !== amount) throw workerErr('Review the amount to pay first.','VALIDATION');
    const rsp = await razorpay(config,request,'/orders',{
      amount,currency:'INR',receipt:quote.receipt,
      notes:{purpose:'woodenmax_window_sandbox_only'},
    });
    if (!ref.test(rsp.id || '') || rsp.amount !== amount || rsp.currency !== 'INR') {
      throw workerErr('Razorpay test order did not match the accepted amount.','VALIDATION');
    }
    return {testOnly:true,orderId:rsp.id,amountPaise:amount,currency:'INR',keyId:config.key,
      proof:await seal(config,{stage:'order',orderId:rsp.id,amount})};
  }
  if (endpoint === 'verify') {
    const order = await unseal(config,input?.proof,'order');
    const {razorpay_payment_id:pid,razorpay_order_id:oid,razorpay_signature:sig} = input || {};
    if (oid !== order.orderId || !ref.test(pid || '') || !/^[0-9a-f]{64}$/.test(sig || '') ||
      !timingSafeEqual(await hmacSha256Hex(config.secret,order.orderId+'|'+pid),sig)) {
      throw workerErr('Test payment verification failed.','SIGNATURE');
    }
    const paid = await razorpay(config,request,'/payments/'+encodeURIComponent(pid));
    if (paid.id !== pid || paid.order_id !== order.orderId || paid.status !== 'captured' ||
        paid.amount !== order.amount || paid.currency !== 'INR') {
      throw workerErr('Matching captured test payment was not confirmed.','VALIDATION');
    }
    return {testOnly:true,verified:true,amountPaise:order.amount,currency:'INR'};
  }
  throw workerErr('Unknown test checkout action.', 'VALIDATION');
}
