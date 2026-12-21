/** Standard mirrors reuse Razorpay, stored orders and fulfilment, with their own exact-price entry point. */
import { errCode, jsonResponse, workerErr } from './http.js';
import { createRazorpayOrder, fetchRazorpayPayment, getRazorpayCredentials, razorpayMode, verifyRazorpayPayment } from './razorpay.js';
import { getOrderByRazorpayOrderId, getQuote, recordPendingOrder, saveQuote, fulfilOrder } from './orders.js';
import { workerPublicOrigin } from './quote-html.js';
import {
  MIRROR_DIRECT, STANDARD_MIRRORS, configuredPickupLocations, directCustomer, directLineItem, directOrderAccessSuffix, mirrorDirectReady,
  isMirrorDirectQuoteId, matchesCapturedMirrorPayment, mirrorDirectTotals, quoteMirrorDirect,
} from './mirror-direct.js';

async function readObject (request) {
  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > 8192) throw workerErr('Request is too large.', 'VALIDATION');
  const raw = await request.text();
  if (raw.length > 8192) throw workerErr('Request is too large.', 'VALIDATION');
  let data;
  try { data = JSON.parse(raw); } catch {
    throw workerErr('Invalid checkout details.', 'VALIDATION');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw workerErr('Invalid checkout details.', 'VALIDATION');
  return data;
}

function failure (request, error) {
  const code = errCode(error);
  const status = ({ MIRROR_DIRECT_UNAVAILABLE: 503, MIRROR_SKU_UNKNOWN: 422,
    PICKUP_NOT_AVAILABLE: 422, VALIDATION: 400, SIGNATURE: 400,
    PAYMENT_MISMATCH: 409, RAZORPAY: 502, CONFIG: 503, AUTH: 503 })[code] || 500;
  const message = status >= 500 && code !== 'MIRROR_DIRECT_UNAVAILABLE'
    ? 'Online mirror checkout could not complete this step. Please try again.' : error.message;
  return jsonResponse({ success: false, error: message, code: code || 'CHECKOUT_FAILED' }, status, request);
}

export function handleMirrorDirectLocations (request, env) {
  const ready = mirrorDirectReady(env);
  return jsonResponse({ success: true, ready, locations: ready ? configuredPickupLocations(env) : [] }, 200, request);
}

export async function handleMirrorDirect (request, env, ctx, action) {
  try {
    const body = await readObject(request);
    if (action === 'verify-payment') return await verifyBrowserPayment(request, env, ctx, body);
    const selection = quoteMirrorDirect(env, body);
    if (action === 'quote') return jsonResponse({ success: true, ...selection }, 200, request);
    if (action !== 'create-order') return jsonResponse({ success: false, error: 'Not found.' }, 404, request);

    const customer = directCustomer(body.lead);
    const creds = getRazorpayCredentials(env);
    const saved = await saveQuote(env, {
      mirrorDirect: true,
      items: [directLineItem(selection)],
      customer,
      sourceUrl: STANDARD_MIRRORS[selection.sku].source,
    });
    const order = await createRazorpayOrder(creds, {
      amount: selection.total_paise,
      currency: 'INR',
      receipt: saved.quoteNo,
      notes: { quote_id: saved.quoteId, purpose: MIRROR_DIRECT, sku: selection.sku, pickup_id: selection.pickup.id },
    });
    if (!/^order_[A-Za-z0-9]+$/.test(order.order_id || '') || order.amount !== selection.total_paise || order.currency !== 'INR') {
      throw workerErr('Gateway order does not match the saved full price.', 'RAZORPAY');
    }
    await recordPendingOrder(env, {
      quoteId: saved.quoteId, quoteVersion: saved.version, razorpayOrderId: order.order_id,
      amountPaise: selection.total_paise, purpose: MIRROR_DIRECT,
    });
    return jsonResponse({
      success: true, ...selection, quote_id: saved.quoteId,
      razorpay_mode: razorpayMode(creds.keyId), ...order,
    }, 200, request);
  } catch (error) {
    return failure(request, error);
  }
}

async function verifyBrowserPayment (request, env, ctx, body) {
  const signatureInput = {};
  for (const k of ['razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature']) {
    signatureInput[k] = typeof body[k] === 'string' ? body[k].trim().slice(0, 128) : '';
  }
  const creds = getRazorpayCredentials(env);
  const v = await verifyRazorpayPayment(creds.keySecret, signatureInput);
  const order = await getOrderByRazorpayOrderId(env, v.order_id);
  if (!order || order.payment_mode !== MIRROR_DIRECT) throw workerErr('Standard-mirror order was not found.', 'VALIDATION');
  const payment = await fetchRazorpayPayment(creds, v.payment_id);
  if (payment.id !== v.payment_id || payment.order_id !== v.order_id) {
    throw workerErr('Payment does not match the saved mirror order.', 'PAYMENT_MISMATCH');
  }
  if (payment.status === 'authorized' || payment.status === 'created') {
    return jsonResponse({ success: true, verified: false, pending: true }, 202, request);
  }
  const result = await finishCapturedMirrorPayment(env, ctx, order, payment, v.payment_id);
  const suffix = directOrderAccessSuffix(order.quote_id);
  const origin = workerPublicOrigin(env);
  const orderNo = encodeURIComponent(result.orderNo);
  return jsonResponse({
    success: true, verified: true, order_no: result.orderNo, pdf_status: result.pdfStatus || 'pending',
    total_paise: result.totalPaise, balance_paise: 0, currency: 'INR', pickup: result.pickup,
    order_url: origin + '/order/' + orderNo + suffix,
    pdf_url: result.pdfStatus === 'ready' ? origin + '/api/order/' + orderNo + '/pdf' + suffix : null,
  }, 200, request);
}

export async function finishCapturedMirrorPayment (env, ctx, order, payment, paymentId) {
  if (!order || order.payment_mode !== MIRROR_DIRECT || !isMirrorDirectQuoteId(order.quote_id)) {
    throw workerErr('Standard-mirror order was not found.', 'VALIDATION');
  }
  const quote = await getQuote(env, order.quote_id);
  if (!quote || quote.version !== order.quote_version) throw workerErr('The original order quote was not found.', 'PAYMENT_MISMATCH');
  const totals = mirrorDirectTotals(quote.items);
  if ((order.payment_id && order.payment_id !== paymentId)
      || Math.round(Number(order.amount_paid_inr) * 100) !== totals.total_paise
      || !matchesCapturedMirrorPayment(payment, paymentId, order.razorpay_order_id, totals.total_paise)) {
    throw workerErr('Captured payment does not match the saved mirror order.', 'PAYMENT_MISMATCH');
  }
  const result = await fulfilOrder(env, ctx, {
    paymentId, razorpayOrderId: order.razorpay_order_id,
    quoteId: order.quote_id, quoteVersion: order.quote_version,
    purpose: MIRROR_DIRECT, capturedAmountPaise: totals.total_paise,
  });
  return { ...result, totalPaise: totals.total_paise, pickup: quote.items[0].mirrorPickup };
}
