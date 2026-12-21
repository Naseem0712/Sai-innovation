(() => {
  'use strict';
  const apiOrigin = 'https://jolly-field-be49.finilexnaseem.workers.dev';
  const prefix = '/api/mirror-direct/';
  const dialog = document.getElementById('mirror-direct-checkout');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const fields = dialog.querySelector('form');
  const detail = dialog.querySelector('[data-detail]');
  const checked = dialog.querySelector('[data-checked]');
  const checkButton = dialog.querySelector('[data-check]');
  const payButton = dialog.querySelector('[data-pay]');
  const retryButton = dialog.querySelector('[data-retry]');
  const closeButton = dialog.querySelector('[data-close]');
  const status = dialog.querySelector('[role="status"]');
  const formatter = new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', maximumFractionDigits:2});
  let selected, estimate, busy = false, proof, attempt = 0, sdk;
  const money = p => formatter.format(p / 100);
  const setStatus = value => { status.textContent = value; };
  const clearCheck = () => {
    estimate = undefined;
    checked.hidden = true;
    detail.hidden = true;
    detail.disabled = true;
    payButton.disabled = true;
  };
  function summarize(result) {
    const v = result && result.sku === selected.sku && result.pincode === fields.elements.pincode.value.trim();
    if (!v || result.currency !== 'INR' || !Number.isSafeInteger(result.total_paise) ||
        result.total_paise !== selected.price || result.shipping_paise !== 0 ||
        !Number.isSafeInteger(result.subtotal_paise) || !Number.isSafeInteger(result.gst_paise) ||
        result.subtotal_paise <= 0 || result.gst_paise < 0 ||
        result.subtotal_paise + result.gst_paise !== result.total_paise) {
      throw new Error('The verified total does not match this page. Do not pay. Please contact WoodenMax.');
    }
    return result;
  }
  async function post(action, payload) {
    let response, data;
    try {
      const ctl = new AbortController();
      const timeout = setTimeout(() => ctl.abort(), 18000);
      response = await fetch(apiOrigin + prefix + action, {
        method:'POST', headers:{'Content-Type':'application/json'}, cache:'no-store',
        body:JSON.stringify(payload), signal:ctl.signal
      }).finally(() => clearTimeout(timeout));
      data = await response.json();
    } catch (_) {
      throw new Error('Could not reach checkout. Please try again.');
    }
    if (!response.ok || data.success !== true) {
      const code = data.code || data.error_code || data.error;
      if (code === 'PINCODE_UNSERVICEABLE') throw new Error('Standard delivery is not available for this PIN code. Try another PIN or ask us about delivery.');
      if (response.status === 503 || response.status === 404) throw new Error('Online checkout is not available right now. You can use the WhatsApp order option instead.');
      throw new Error('Could not complete this checkout step. Check your details and try again.');
    }
    return data;
  }
  function setBusy(value) {
    busy = value;
    fields.elements.pincode.disabled = value || !!proof;
    checkButton.disabled = value || !!proof;
    payButton.disabled = value || !estimate || !!proof;
    retryButton.disabled = value;
    closeButton.disabled = value || !!proof;
  }
  function parseOrderUrl(value, orderNo) {
    try {
      const u = new URL(value, apiOrigin);
      if ((u.origin !== apiOrigin && u.origin !== location.origin) ||
          !/^\/order\/[A-Za-z0-9_-]+\/?$/.test(u.pathname) ||
          u.pathname.replace(/\/$/,'').split('/').pop() !== orderNo) return null;
      return u.href;
    } catch (_) { return null; }
  }
  function paymentSdk() {
    if (window.Razorpay) return Promise.resolve();
    if (!sdk) sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      const finish = () => {
        clearTimeout(watch);
        if (window.Razorpay) resolve();
        else {
          script.remove();
          reject(new Error('Could not load secure payment. No payment was taken.'));
        }
      };
      const watch = setTimeout(finish, 12000);
      script.onload = script.onerror = finish;
      document.head.append(script);
    }).catch(e => { sdk = undefined; throw e; });
    return sdk;
  }
  function selectVariant(button) {
    if (busy || proof) return;
    selected = {sku:button.dataset.mirrorSku, price:Number(button.dataset.totalPaise)};
    attempt++;
    fields.reset();
    clearCheck();
    retryButton.hidden = true;
    setBusy(false);
    dialog.querySelector('[data-current]').textContent =
      button.closest('[data-variant]').querySelector('h3').textContent.trim().replace(/ · Selected$/, '') + ' · ' + money(selected.price) + ' including GST';
    setStatus('Check your delivery PIN before paying.');
    dialog.showModal();
    if (!dialog.querySelector('#mirror-pin').matches(':focus')) dialog.querySelector('#mirror-pin').focus();
  }
  const buttons = Array.from(document.querySelectorAll('button[data-mirror-sku]'));
  buttons.forEach(button => button.addEventListener('click', () => selectVariant(button)));
  const healthController = new AbortController();
  const healthTimeout = setTimeout(() => healthController.abort(), 6000);
  fetch(apiOrigin + '/health', {cache:'no-store', signal:healthController.signal})
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      if (data && data.mirror_direct_ready === true) buttons.forEach(button => { button.hidden = false; });
    })
    .catch(() => { /* Fail closed; no live online buying until readiness is known. */ })
    .finally(() => clearTimeout(healthTimeout));
  closeButton.addEventListener('click', () => { if (!busy && !proof) dialog.close(); });
  dialog.addEventListener('cancel', e => { if (busy || proof) e.preventDefault(); });
  fields.elements.pincode.addEventListener('input', () => { if (!busy && !proof) { attempt++; clearCheck(); setStatus('Check this PIN again before paying.'); } });
  checkButton.addEventListener('click', async () => {
    if (busy || !selected || !fields.elements.pincode.reportValidity()) return;
    const current = ++attempt;
    clearCheck();
    setBusy(true);
    setStatus('Checking delivery eligibility…');
    try {
      const data = await post('quote', {sku:selected.sku, pincode:fields.elements.pincode.value.trim()});
      if (current !== attempt) return;
      estimate = summarize(data);
      checked.textContent = 'Mirror ' + money(data.subtotal_paise) + ' + GST ' + money(data.gst_paise) + ' + standard delivery ₹0. Total: ' + money(data.total_paise) + '. Supply only.';
      checked.hidden = false;
      detail.hidden = false;
      detail.disabled = false;
      payButton.textContent = 'Pay ' + money(data.total_paise);
      setStatus('');
    } catch (e) {
      if (current === attempt) setStatus(e.message);
    } finally {
      if (current === attempt) setBusy(false);
    }
  });
  let activeOrder;
  function showCheckout() { if (!dialog.open) dialog.showModal(); }
  async function verify() {
    if (!proof || busy || !activeOrder) return;
    setBusy(true);
    retryButton.hidden = true;
    setStatus('Verifying payment. Do not pay again.');
    try {
      const result = await post('verify-payment', proof);
      if (result.verified !== true || result.pending === true) {
        setStatus('Payment confirmation is pending. Do not pay again. Check payment status below.');
        retryButton.hidden = false;
        return;
      }
      const url = parseOrderUrl(result.order_url, result.order_no);
      if (result.balance_paise !== 0 || result.total_paise !== activeOrder.amount || !url) {
        setStatus('Payment was reported but the confirmation details do not match. Do not pay again. Contact WoodenMax with your payment receipt.');
        return;
      }
      setStatus('Payment confirmed. Opening your order…');
      location.assign(url);
    } catch (_) {
      retryButton.hidden = false;
      setStatus('We could not verify the payment yet. Do not pay again. Check payment status or contact WoodenMax.');
    } finally { setBusy(false); }
  }
  retryButton.addEventListener('click', verify);
  fields.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy || proof || !estimate || !fields.reportValidity()) return;
    const lead = {};
    ['name','mobile','email','address','city','state'].forEach(k => lead[k] = fields.elements[k].value.trim());
    setBusy(true);
    setStatus('Preparing secure payment…');
    try {
      await paymentSdk();
      const order = await post('create-order', {sku:selected.sku, pincode:fields.elements.pincode.value.trim(), lead});
      summarize(order);
      if (order.amount !== estimate.total_paise || !/^order_[A-Za-z0-9]+$/.test(order.order_id || '') ||
          !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(order.key_id || '') ||
          (/^(?:www\.)?woodenmax\.in$/.test(location.hostname) && !/^rzp_live_/.test(order.key_id))) {
        throw new Error('The secure order amount or reference did not match. Please do not pay.');
      }
      activeOrder = order;
      const checkout = new window.Razorpay({
        key:order.key_id, order_id:order.order_id, amount:order.amount, currency:'INR',
        name:'WoodenMax', description:'Standard mirror · ' + selected.sku,
        prefill:{name:lead.name,email:lead.email,contact:lead.mobile},
        handler: response => {
          proof = {
            razorpay_order_id:response && response.razorpay_order_id,
            razorpay_payment_id:response && response.razorpay_payment_id,
            razorpay_signature:response && response.razorpay_signature
          };
          showCheckout();
          if (proof.razorpay_order_id !== order.order_id || !proof.razorpay_payment_id || !proof.razorpay_signature) {
            setBusy(false);
            setStatus('Payment details did not match this order. Do not pay again. Contact WoodenMax with your receipt.');
            return;
          }
          setBusy(false);
          void verify();
        },
        modal:{ondismiss:() => {
          if (proof) return;
          showCheckout();
          setBusy(false);
          setStatus('The payment window closed. If your account was debited, do not retry; contact WoodenMax.');
        }}
      });
      checkout.on('payment.failed', () => {
        if (!proof) setStatus('Payment was not confirmed. If your account was debited, do not retry; contact WoodenMax.');
      });
      setStatus('Your secure payment window is open.');
      // Razorpay mounts its iframe outside this native dialog.
      // Leave the top layer before opening so the secure modal is interactive.
      dialog.close();
      checkout.open();
    } catch (err) {
      showCheckout();
      setBusy(false);
      setStatus(err.message || 'Online payment is unavailable. Please try again later.');
    }
  });
})();
