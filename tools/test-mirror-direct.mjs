import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import worker from '../worker/index.js';
import { hmacSha256Hex } from '../worker/http.js';
import { resolveAmountPaise } from '../worker/orders.js';
import { STANDARD_MIRRORS } from '../worker/mirror-direct.js';

const origin = 'https://checkout.test';
const secret = 'unit-fixture-payment-secret';
const hook = 'unit-fixture-webhook-secret';
const pickup = {
  id: 'test-vrl-point', carrier: 'VRL', name: 'Fixture VRL collection point', city: 'Fixture city',
  state: 'Fixture state', pincode: '500001', address: 'Fixture carrier address',
  instructions: 'Bring the mock collection reference',
}; // local fixture only, not a proposed production location
const pickup_id = pickup.id;
const railPickup = { ...pickup, id: 'test-rail-point', carrier: 'RAIL', name: 'Fixture rail parcel office' };
const lead = { name: 'Mirror test', mobile: '9876543210', email: 'buyer@example.test', address: 'Test billing address', city: 'Hyderabad', state: 'Telangana' };

function database (sqlite) {
  return {
    prepare (query) {
      const statement = sqlite.prepare(query);
      const Bound = (args) => ({
        first: async () => statement.get(...args) || null,
        all: async () => ({ results: statement.all(...args) }),
        run: async () => ({ meta: statement.run(...args) }),
      });
      return { ...Bound([]), bind: (...args) => Bound(args) };
    },
  };
}

test('standard mirror catalog, full GST checkout and exactly one paid order', async (t) => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8'));
  t.after(() => sqlite.close());
  const emails = [], pdfHtml = [], gatewayOrders = [], payments = new Map();
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url, opts = {}) => {
    const path = new URL(String(url));
    if (path.origin === 'https://api.razorpay.com' && path.pathname === '/v1/orders' && opts.method === 'POST') {
      const body = JSON.parse(opts.body);
      gatewayOrders.push(body);
      return Response.json({ id: 'order_Mock' + gatewayOrders.length, amount: body.amount, currency: body.currency });
    }
    if (path.origin === 'https://api.razorpay.com' && path.pathname.startsWith('/v1/payments/')) {
      return Response.json(payments.get(path.pathname.split('/').pop()) || {}, { status: payments.has(path.pathname.split('/').pop()) ? 200 : 404 });
    }
    if (path.origin === 'https://api.resend.com') {
      emails.push(JSON.parse(opts.body));
      return Response.json({ id: 'mock-email-' + emails.length });
    }
    throw Error('Unexpected external request: ' + path.origin + path.pathname);
  };
  const env = {
    DB: database(sqlite), WORKER_ORIGIN: origin, MIRROR_DIRECT_ENABLED: 'true',
    MIRROR_DIRECT_PICKUP_LOCATIONS: JSON.stringify([pickup, railPickup]),
    RAZORPAY_KEY_ID: 'rzp_live_Mock', RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: hook,
    RESEND_API_KEY: 're_fixture', ADMIN_EMAIL: 'admin@example.test', ORDER_FROM_EMAIL: 'receipt@example.test',
    BROWSER: { async quickAction(_method, { html }) { pdfHtml.push(html); return new Response('%PDF-1.7\n' + 'fixture '.repeat(950)); } },
  };
  const request = (path, payload, v = env, moreHeaders = {}) => {
    const options = payload === undefined ? undefined : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...moreHeaders },
      body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    };
    return worker.fetch(new Request(origin + path, options), v, undefined);
  };
  const post = (path, body, v) => request('/api/mirror-direct/' + path, body, v);
  assert.equal((await (await request('/health')).json()).mirror_direct_ready, true);
  const available = await (await request('/api/mirror-direct/locations')).json();
  assert.deepEqual(available, { success: true, ready: true, locations: [pickup, railPickup] });
  assert.deepEqual(await (await request('/api/mirror-direct/locations', undefined, { ...env, MIRROR_DIRECT_PICKUP_LOCATIONS: '' })).json(), { success: true, ready: false, locations: [] });
  for (const vars of [{ MIRROR_DIRECT_ENABLED: '' }, { MIRROR_DIRECT_PICKUP_LOCATIONS: '' }, { MIRROR_DIRECT_PICKUP_LOCATIONS: JSON.stringify([{ ...pickup, address: '' }]) }, { RAZORPAY_KEY_ID: 'rzp_test_Mock' }, { RESEND_API_KEY: '' }]) {
    const blocked = await post('quote', { sku: 'WM-MIR-RECT-18X24-V120', pickup_id }, { ...env, ...vars });
    assert.equal(blocked.status, 503);
    assert.equal((await blocked.json()).code, 'MIRROR_DIRECT_UNAVAILABLE');
  }
  const expected = [376184, 601800, 1003000, 420434, 672600, 1121000, 230100, 383500, 460200, 354000, 553184, 796500];
  assert.equal(Object.keys(STANDARD_MIRRORS).length, 12);
  for (const [i, sku] of Object.keys(STANDARD_MIRRORS).entries()) {
    const q = await (await post('quote', { sku, pickup_id })).json();
    assert.equal(q.shipping_paise, 0);
    assert.deepEqual(q.pickup, pickup);
    assert.equal(q.subtotal_paise + q.gst_paise, expected[i]);
    assert.equal(q.total_paise, expected[i]);
  }
  const sku = 'WM-MIR-BACK-18X30-V120';
  assert.equal((await post('quote', { sku, pickup_id: 'unsupported', pincode: pickup.pincode })).status, 422);
  assert.equal((await post('quote', { sku: 'unknown', pickup_id })).status, 422);
  assert.equal((await post('create-order', { sku, pickup_id, lead: { ...lead, email: '' } })).status, 400);
  assert.equal(gatewayOrders.length, 0);
  assert.equal(resolveAmountPaise({ items: [{ exactAmount: 1234 }] }, 'order_booking'), 100000);
  assert.equal(resolveAmountPaise({ items: [{ exactAmount: 1234 }] }, 'order_full_pay'), 123400);

  const response = await post('create-order', { sku, pickup_id, lead, amount: 1, shipping_paise: 123, qty: 99, currency: 'USD' });
  assert.equal(response.status, 200, await response.clone().text());
  const order = await response.json();
  assert.equal(order.amount, 376184);
  assert.equal(order.gst_paise, 57384);
  assert.equal(gatewayOrders[0].amount, 376184);
  assert.equal(gatewayOrders[0].currency, 'INR');
  assert.equal((await request('/api/create-order', { quote_id: order.quote_id })).status, 400);
  assert.equal((await request('/api/quote', { quote_id: order.quote_id, items: [{ exactAmount: 1 }] })).status, 400);
  assert.equal(sqlite.prepare('SELECT total_inr FROM quotes WHERE id = ?').get(order.quote_id).total_inr, 3761.84);
  assert.equal(sqlite.prepare('SELECT amount_paid_inr FROM orders WHERE razorpay_order_id = ?').get(order.order_id).amount_paid_inr, 3761.84);

  const paymentId = 'pay_Mock1';
  const callback = {
    razorpay_order_id: order.order_id, razorpay_payment_id: paymentId,
    razorpay_signature: await hmacSha256Hex(secret, order.order_id + '|' + paymentId),
  };
  assert.equal((await request('/api/verify-payment', callback)).status, 400); // legacy path stays separate
  const captured = { id: paymentId, order_id: order.order_id, amount: 376184, currency: 'INR', status: 'captured', captured: true, amount_refunded: 0 };
  payments.set(paymentId, { ...captured, status: 'authorized', captured: false });
  assert.equal((await post('verify-payment', callback)).status, 202);
  payments.set(paymentId, { ...captured, amount: 376183 });
  assert.equal((await post('verify-payment', callback)).status, 409);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM orders WHERE payment_id IS NOT NULL').get().n, 0);

  payments.set(paymentId, captured);
  const paid = await (await post('verify-payment', callback, { ...env, MIRROR_DIRECT_PICKUP_LOCATIONS: JSON.stringify([{ ...pickup, name: 'Changed after order' }]) })).json();
  assert.deepEqual(paid.pickup, pickup);
  assert.equal(paid.verified, true);
  assert.equal(paid.total_paise, 376184);
  assert.equal(paid.balance_paise, 0);
  assert.equal(paid.pdf_status, 'ready');
  assert.equal((await request('/order/' + paid.order_no)).status, 404);
  assert.equal((await request('/api/order/' + paid.order_no)).status, 404);
  assert.equal((await request('/api/order/' + paid.order_no + '/pdf')).status, 404);
  assert.equal((await request('/api/quote/' + order.quote_id)).status, 404);
  const privatePage = await request(paid.order_url.slice(origin.length));
  assert.equal(privatePage.status, 200);
  assert.equal(privatePage.headers.get('Referrer-Policy'), 'no-referrer');
  const receipt = await privatePage.text();
  assert.match(receipt, /₹3,761\.84/);
  assert.match(receipt, /Fixture VRL collection point/);
  assert.match(receipt, /home delivery and installation are not included/);
  assert.doesNotMatch(receipt, /Test billing address/);
  assert.equal((await request(paid.pdf_url.slice(origin.length))).status, 200);
  assert.match(pdfHtml[0], /₹3,761\.84/);
  assert.match(pdfHtml[0], /No balance is due/);
  assert.match(pdfHtml[0], /Fixture carrier address/);
  assert.match(pdfHtml[0], /Customer Pickup Point/);
  assert.doesNotMatch(pdfHtml[0], /api.qrserver.com|15 Lakh|final measurement|50% advance/);
  assert.equal(emails.length, 2);
  const email = emails.find((m) => m.to.includes('buyer@example.test')).text;
  assert.match(email, /₹3,761\.84/);
  assert.match(email, /Fixture VRL collection point/);
  assert.match(email, /Customer pickup only/);
  assert.match(email, /LR number/);
  assert.match(receipt, /Not yet ready for collection/);

  const event = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: captured } } });
  const webhookHeaders = { 'X-Razorpay-Signature': await hmacSha256Hex(hook, event) };
  const same = await (await request('/api/razorpay-webhook', event, env, webhookHeaders)).json();
  assert.equal(same.order_no, paid.order_no);
  assert.equal(same.duplicate, true);
  assert.equal(pdfHtml.length, 1);
  assert.equal(emails.length, 2);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM orders WHERE payment_id IS NOT NULL').get().n, 1);
  const row = sqlite.prepare('SELECT order_total_inr, amount_paid_inr, balance_due_inr FROM orders WHERE payment_id = ?').get(paymentId);
  assert.equal(row.order_total_inr, 3761.84);
  assert.equal(row.amount_paid_inr, 3761.84);
  assert.equal(row.balance_due_inr, 0);

  // A customer closing the page before the callback still gets a completed order.
  const second = await (await post('create-order', { sku, pickup_id: railPickup.id, lead })).json();
  const secondCapture = { ...captured, id: 'pay_Mock2', order_id: second.order_id };
  const event2 = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: secondCapture } } });
  const result = await (await request('/api/razorpay-webhook', event2, { ...env, MIRROR_DIRECT_ENABLED: '' },
    { 'X-Razorpay-Signature': await hmacSha256Hex(hook, event2) })).json();
  assert.equal(result.success, true);
  assert.match(pdfHtml[1], /Indian Railways/);
  assert.match(pdfHtml[1], /PRR number/);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM orders WHERE payment_id IS NOT NULL').get().n, 2);
});
