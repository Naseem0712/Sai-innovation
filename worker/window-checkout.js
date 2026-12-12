/**
 * Read-only checkout review. Recheck WEOS and freight before any future order
 * creation. This module does not create a Razorpay order or store a customer.
 */
import { workerErr } from './http.js';
import { MAX_ORDER_PAISE } from './razorpay.js';

const PRICE_URL = 'https://weos.allukraft.com/api/public/woodenmax/window-preview';
const PAGE = /^[a-z0-9][a-z0-9-]{2,79}$/;
const PICK = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const compare = (a, b) => a === b;
// In paise: keep exact unit prices and round GST once on the full goods subtotal.
const paise = value => Number.isFinite(value) && value > 0 ? Math.round(value * 100) : 0;

function review (reason) {
  return { status: 'manual_review', reason, canPay: false };
}

function pinPolicy (env, pin) {
  if (!/^[1-9]\d{5}$/.test(pin)) return null;
  try {
    const policies = JSON.parse(env.WINDOW_DELIVERY_QUOTES_JSON || '{}');
    const row = Object.hasOwn(policies, pin) && policies[pin];
    // The current India WEOS price assumes installation, so do not apply it to
    // a supply-only route. Update this check only when a verified supply price exists.
    return row?.scope === 'supply_installation' && Number.isSafeInteger(row.freightTotalPaise) &&
      row.freightTotalPaise >= 0 && row.freightTotalPaise <= MAX_ORDER_PAISE ? row : null;
  } catch { return null; }
}

function selectionFor (item) {
  const w = item?.weosWindow;
  const s = w?.selection;
  if (w?.basis !== 'verified' || w?.serviceScope !== 'supply_installation' ||
      !s || s.market !== 'IN' || !PAGE.test(w.page || '') || !PICK.test(item.productId || '') ||
      !PICK.test(s.glass || '') || !PICK.test(s.finish || '')) return null;
  const { width, height, qty, glass, finish, series, tracks, glass_count, mesh_count, opening, extras } = s;
  if (![width,height].every(n => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 20000) ||
      !Number.isInteger(qty) || qty < 1 || qty > 100 || String(item.qty) !== String(qty) ||
      (extras != null && extras !== 'none') || s.stackSide != null) return null;
  if (series != null && (series !== item.productId || !PICK.test(series))) return null;
  if (opening != null && !/^(side_hung_left|side_hung_right|top_hung|fixed)$/.test(opening)) return null;
  if (tracks != null && ![2,3].includes(tracks)) return null;
  if (glass_count != null && ![1,2,3,4].includes(glass_count)) return null;
  if (mesh_count != null && ![0,1,2].includes(mesh_count)) return null;
  return { page:w.page, width,height,qty,glass,finish,market:'IN',
    ...(series != null ? {series} : {}), ...(opening != null ? {opening} : {}),
    ...(tracks != null ? {tracks} : {}), ...(glass_count != null ? {glass_count} : {}),
    ...(mesh_count != null ? {mesh_count} : {}) };
}

async function verifyLine (item, request, fetchPrice) {
  const response = await fetchPrice(PRICE_URL, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json',Accept:'application/json'},
    body:JSON.stringify(request),
  });
  if (!response.ok) return null;
  const line = await response.json();
  const same = line.priceBasis === 'verified' && line.product === item.productId && line.market === 'IN' &&
    line.serviceScope === 'supply_installation' && compare(line.widthMm, request.width) &&
    compare(line.heightMm, request.height) && compare(line.quantity, request.qty) &&
    compare(line.glass, request.glass) && compare(line.finish, request.finish) &&
    (request.opening == null || line.opening === request.opening) &&
    (request.tracks == null || line.trackCount === request.tracks) &&
    (request.glass_count == null || line.glassShutters === request.glass_count) &&
    (request.mesh_count == null || line.meshShutters === request.mesh_count);
  const amount = same ? paise(line.priceBeforeGst?.lineTotal) : 0;
  return Number.isSafeInteger(amount) && amount > 0 && amount <= MAX_ORDER_PAISE ? amount : null;
}

export async function checkWindowCheckout (input, env, fetchPrice = fetch) {
  if (env.WINDOW_CHECKOUT_REVIEW_ENABLED !== '1') return review('checkout_not_open');
  if (!Array.isArray(input?.items) || input.items.length < 1 || input.items.length > 12) {
    throw workerErr('Check one to twelve window lines per estimate.', 'VALIDATION');
  }
  const shipping = pinPolicy(env, String(input.pincode || '').trim());
  if (!shipping) return review('delivery_needs_confirmation');
  const lines = input.items.map(selectionFor);
  if (lines.some(row => !row)) return review('configuration_needs_confirmation');

  const amounts = [];
  // Bound simultaneous WEOS calls so the worker stays below its connection limit.
  for (let i = 0; i < lines.length; i += 4) {
    let chunk;
    try {
      chunk = await Promise.all(lines.slice(i, i+4).map((row,k) => verifyLine(input.items[i+k],row,fetchPrice)));
    } catch { return review('pricing_unavailable'); }
    if (chunk.some(amount => !amount)) return review('configuration_needs_confirmation');
    amounts.push(...chunk);
  }
  const subtotalPaise = amounts.reduce((a,b) => a+b,0);
  const gstPaise = Math.round(subtotalPaise * 18 / 100);
  const totalPaise = subtotalPaise + gstPaise + shipping.freightTotalPaise;
  if (totalPaise > MAX_ORDER_PAISE) return review('amount_needs_confirmation');
  const changed = amounts.some((amount,i) => amount !== paise(input.items[i].exactAmount));
  return { status:changed ? 'price_updated' : 'estimate_checked', canPay:false,
    currency:'INR', subtotalPaise, gstPaise, freightPaise:shipping.freightTotalPaise, totalPaise,
    lineAmountsPaise:amounts };
}
