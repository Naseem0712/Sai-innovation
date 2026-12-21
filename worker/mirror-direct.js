/** Standard-mirror purchase rules. Base and tax are exact paise, never browser input. */
import { timingSafeEqual, workerErr } from './http.js';

export const MIRROR_DIRECT = 'mirror_direct';
export const isMirrorDirectQuoteId = (id) => /^md_[0-9a-f-]{36}$/.test(String(id || ''));

const SKU_ROWS = [
  [
    "WM-MIR-BACK-18X30-V120",
    "Rectangular Backlit Touch LED Mirror",
    "18 × 30 in",
    318800,
    "https://woodenmax.in/products/mirror-profiles/standard-rectangular-backlit-led-mirror"
  ],
  [
    "WM-MIR-BACK-24X36-V120",
    "Rectangular Backlit Touch LED Mirror",
    "24 × 36 in",
    510000,
    "https://woodenmax.in/products/mirror-profiles/standard-rectangular-backlit-led-mirror"
  ],
  [
    "WM-MIR-BACK-30X48-V120",
    "Rectangular Backlit Touch LED Mirror",
    "30 × 48 in",
    850000,
    "https://woodenmax.in/products/mirror-profiles/standard-rectangular-backlit-led-mirror"
  ],
  [
    "WM-MIR-CTYPE-18X30-V120",
    "C-Type LED Mirror",
    "18 × 30 in",
    356300,
    "https://woodenmax.in/products/mirror-profiles/standard-c-type-led-mirror"
  ],
  [
    "WM-MIR-CTYPE-24X36-V120",
    "C-Type LED Mirror",
    "24 × 36 in",
    570000,
    "https://woodenmax.in/products/mirror-profiles/standard-c-type-led-mirror"
  ],
  [
    "WM-MIR-CTYPE-30X48-V120",
    "C-Type LED Mirror",
    "30 × 48 in",
    950000,
    "https://woodenmax.in/products/mirror-profiles/standard-c-type-led-mirror"
  ],
  [
    "WM-MIR-RECT-18X24-V120",
    "Rectangular Touch LED Mirror",
    "18 × 24 in",
    195000,
    "https://woodenmax.in/products/mirror-profiles/standard-rectangular-touch-led-mirror"
  ],
  [
    "WM-MIR-RECT-24X30-V120",
    "Rectangular Touch LED Mirror",
    "24 × 30 in",
    325000,
    "https://woodenmax.in/products/mirror-profiles/standard-rectangular-touch-led-mirror"
  ],
  [
    "WM-MIR-RECT-24X36-V120",
    "Rectangular Touch LED Mirror",
    "24 × 36 in",
    390000,
    "https://woodenmax.in/products/mirror-profiles/standard-rectangular-touch-led-mirror"
  ],
  [
    "WM-MIR-ROUND-24X24-V120",
    "Round Slim Frame LED Mirror",
    "24 in diameter",
    300000,
    "https://woodenmax.in/products/mirror-profiles/standard-round-slim-led-mirror"
  ],
  [
    "WM-MIR-ROUND-30X30-V120",
    "Round Slim Frame LED Mirror",
    "30 in diameter",
    468800,
    "https://woodenmax.in/products/mirror-profiles/standard-round-slim-led-mirror"
  ],
  [
    "WM-MIR-ROUND-36X36-V120",
    "Round Slim Frame LED Mirror",
    "36 in diameter",
    675000,
    "https://woodenmax.in/products/mirror-profiles/standard-round-slim-led-mirror"
  ]
];

export const STANDARD_MIRRORS = Object.freeze(Object.fromEntries(SKU_ROWS.map(
  ([sku, name, size, subtotal_paise, source]) => [
    sku, Object.freeze({ sku, name, size, subtotal_paise, source }),
  ],
)));

export function configuredPickupLocations (env) {
  let raw;
  try { raw = JSON.parse(String(env.MIRROR_DIRECT_PICKUP_LOCATIONS || '').trim()); } catch { return []; }
  if (!Array.isArray(raw) || !raw.length || raw.length > 1000) return [];
  const ids = new Set();
  const locations = [];
  const text = (value, limit) => {
    const v = typeof value === 'string' ? value.trim() : '';
    return v && v.length <= limit && !/[\u0000-\u001f\u007f]/.test(v) ? v : '';
  };
  for (const row of raw) {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const pickup = {
      id: text(row.id, 64), carrier: text(row.carrier, 4), name: text(row.name, 120),
      city: text(row.city, 100), state: text(row.state, 100), pincode: text(row.pincode, 6),
      address: text(row.address, 400), instructions: text(row.instructions, 700),
    };
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(pickup.id) || ids.has(pickup.id)
        || !['VRL', 'RAIL'].includes(pickup.carrier)
        || !/^[1-9][0-9]{5}$/.test(pickup.pincode)
        || !pickup.name || !pickup.city || !pickup.state || !pickup.address || !pickup.instructions) return [];
    ids.add(pickup.id);
    locations.push(pickup);
  }
  return locations;
}

export function pickupCarrierName (carrier) {
  return carrier === 'VRL' ? 'VRL' : 'Indian Railways';
}

export function pickupTrackingLabel (carrier) {
  return carrier === 'VRL' ? 'LR number' : 'PRR number';
}

export function mirrorDirectReady (env) {
  // Only confirmed collection points are offered. A postal directory is not coverage.
  return String(env.MIRROR_DIRECT_ENABLED || '').trim().toLowerCase() === 'true'
    && configuredPickupLocations(env).length > 0
    && /^rzp_live_[A-Za-z0-9]+$/.test(String(env.RAZORPAY_KEY_ID || '').trim())
    && /^re_/.test(String(env.RESEND_API_KEY || '').trim())
    && Boolean(env.DB && env.RAZORPAY_KEY_SECRET && env.RAZORPAY_WEBHOOK_SECRET);
}

export function quoteMirrorDirect (env, payload = {}) {
  if (!mirrorDirectReady(env)) {
    throw workerErr('Online checkout is currently unavailable for standard mirrors.', 'MIRROR_DIRECT_UNAVAILABLE');
  }
  const sku = String(payload.sku || '').trim();
  if (!Object.hasOwn(STANDARD_MIRRORS, sku)) throw workerErr('Choose a listed standard mirror.', 'MIRROR_SKU_UNKNOWN');
  const pickupId = typeof payload.pickup_id === 'string' ? payload.pickup_id.trim() : '';
  const pickup = configuredPickupLocations(env).find((location) => location.id === pickupId);
  if (!pickup) throw workerErr('Choose a verified customer pickup point.', 'PICKUP_NOT_AVAILABLE');
  const item = STANDARD_MIRRORS[sku];
  const gst_paise = Math.floor((item.subtotal_paise * 18 + 50) / 100);
  return {
    sku,
    pickup,
    currency: 'INR',
    subtotal_paise: item.subtotal_paise,
    gst_paise,
    shipping_paise: 0,
    total_paise: item.subtotal_paise + gst_paise,
  };
}

export function directCustomer (lead) {
  const c = lead && typeof lead === 'object' ? lead : {};
  const clean = (value, max) => {
    const s = typeof value === 'string' ? value.trim() : '';
    if (s.length > max || /[\u0000-\u001f\u007f]/.test(s)) {
      throw workerErr('Check the address and contact details.', 'VALIDATION');
    }
    return s;
  };
  const customer = {
    name: clean(c.name, 100),
    mobile: clean(c.mobile, 20).replace(/[+\s-]/g, '').replace(/^91(?=[6-9][0-9]{9}$)/, ''),
    email: clean(c.email, 200),
    address: clean(c.address, 400),
    city: clean(c.city, 100),
    state: clean(c.state, 100),
    pincode: clean(c.pincode, 6),
    country: 'India',
  };
  if (!customer.name || !/^[6-9][0-9]{9}$/.test(customer.mobile)
      || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)
      || (customer.pincode && !/^[1-9][0-9]{5}$/.test(customer.pincode))) {
    throw workerErr('Enter your name, mobile and email, and a valid billing PIN if provided.', 'VALIDATION');
  }
  return customer;
}

export function directLineItem (selection) {
  const row = STANDARD_MIRRORS[selection.sku];
  return {
    sku: row.sku,
    productName: row.name,
    category: 'Mirror Profiles',
    qty: 1,
    exactAmount: selection.subtotal_paise / 100,
    mirrorPickup: { ...selection.pickup },
    mirrorDirectPaise: {
      subtotal: selection.subtotal_paise,
      gst: selection.gst_paise,
      shipping: selection.shipping_paise,
      total: selection.total_paise,
    },
    details: [
      { label: 'SKU', value: row.sku },
      { label: 'Size', value: row.size },
      { label: 'Finish', value: 'Matt Black Aluminium' },
      { label: 'Glass', value: 'Saint-Gobain mirror glass' },
      { label: 'Lighting', value: 'V120 LED, 3A touch sensor and 5A driver' },
      { label: 'Supply', value: 'Supply only; no home delivery or installation' },
      { label: 'Pickup carrier', value: pickupCarrierName(selection.pickup.carrier) },
      { label: 'Pickup point', value: selection.pickup.name },
      { label: 'Pickup address', value: [selection.pickup.address, selection.pickup.city, selection.pickup.state, selection.pickup.pincode].join(', ') },
      { label: 'Collection instructions', value: selection.pickup.instructions },
    ],
  };
}

/** Persisted immutable quote item. Do not reprice existing orders on catalog updates. */
export function mirrorDirectTotals (items) {
  const exact = items && items.length === 1 && items[0].mirrorDirectPaise;
  const pickup = exact && items[0].mirrorPickup;
  if (!pickup || !['VRL', 'RAIL'].includes(pickup.carrier) || !pickup.id || !pickup.name || !pickup.address || !pickup.instructions
      || !exact || ![exact.subtotal, exact.gst, exact.total].every(Number.isSafeInteger) || exact.subtotal < 100
      || exact.shipping !== 0 || exact.gst !== Math.floor((exact.subtotal * 18 + 50) / 100)
      || exact.total !== exact.subtotal + exact.gst) {
    throw workerErr('The stored mirror order amount could not be verified.', 'CONFIG');
  }
  return {
    subtotal_inr: exact.subtotal / 100,
    gst_inr: exact.gst / 100,
    total_inr: exact.total / 100,
    total_paise: exact.total,
  };
}

export function matchesCapturedMirrorPayment (payment, paymentId, razorpayOrderId, totalPaise) {
  return payment && payment.id === paymentId && payment.order_id === razorpayOrderId
    && payment.status === 'captured' && payment.captured === true
    && payment.currency === 'INR' && payment.amount === totalPaise
    && payment.amount_refunded === 0;
}

export function canReadMirrorDirectOrder (row, request) {
  if (!row || row.payment_mode !== MIRROR_DIRECT) return Boolean(row);
  const access = new URL(request.url).searchParams.get('access') || '';
  return Boolean(row.payment_id) && timingSafeEqual(access, row.quote_id);
}

export function directOrderAccessSuffix (access, anotherParam = false) {
  return access ? (anotherParam ? '&' : '?') + 'access=' + encodeURIComponent(access) : '';
}

export function displayMoney (n, exact = false) {
  const digits = exact ? 2 : 0;
  return '₹' + (Number(n) || 0).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}
