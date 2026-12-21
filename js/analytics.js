/**
 * Google Analytics — WoodenMax
 * One generate_lead per successful form/email only; debounced calculator noise.
 */
(function () {
  'use strict';

  if (window._wmAnalyticsInitialized) return;
  window._wmAnalyticsInitialized = true;

  /** Always queue/send — never skip registering handlers if gtag loads late. */
  function sendEvent(eventName, params) {
    var payload = Object.assign({}, params || {});
    if (!payload.page_path && typeof window !== 'undefined' && window.location) {
      payload.page_path = window.location.pathname;
    }
    if (typeof gtag === 'function') {
      gtag('event', eventName, payload);
      return;
    }
    window.dataLayer = window.dataLayer || [];
    // Queue the same command shape as the inline gtag shim.
    (function () { window.dataLayer.push(arguments); })('event', eventName, payload);
  }

  var lastLeadKey = '';
  var lastLeadAt = 0;
  var debounceTimers = {};
  var successfulRequestTokens = new WeakSet();

  function firstSuccess(token) {
    if (!token || typeof token !== 'object') return true;
    if (successfulRequestTokens.has(token)) return false;
    successfulRequestTokens.add(token);
    return true;
  }

  function debounce(key, fn, ms) {
    if (debounceTimers[key]) clearTimeout(debounceTimers[key]);
    debounceTimers[key] = setTimeout(fn, ms);
  }

  /** Single GA4 conversion event — deduped within 5s for same method+path */
  function trackLeadConversion(method, extra, requestToken) {
    var pagePath = typeof window !== 'undefined' && window.location ? window.location.pathname : '';
    var dedupeKey = (method || 'unknown') + '|' + pagePath;
    var now = Date.now();
    // Real calculator submissions carry an identity: don't suppress two genuinely
    // separate submissions just because they happened within five seconds.
    if (!requestToken) {
      if (dedupeKey === lastLeadKey && now - lastLeadAt < 5000) return;
      lastLeadKey = dedupeKey;
      lastLeadAt = now;
    }

    var params = {
      method: method || 'unknown',
      event_category: 'Lead',
      page_path: pagePath,
      value: 1
    };
    if (extra && typeof extra === 'object') {
      Object.keys(extra).forEach(function (k) {
        params[k] = extra[k];
      });
    }
    sendEvent('generate_lead', params);
  }

  window.trackLeadConversion = trackLeadConversion;

  // --- Light engagement (no periodic spam; GA4 already measures engagement) ---
  var totalEngagementMs = 0;
  var lastActiveAt = Date.now();
  var pageVisible = true;
  var engagementSent = false;

  function tickEngagement() {
    if (pageVisible) totalEngagementMs += Date.now() - lastActiveAt;
    lastActiveAt = Date.now();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (pageVisible) tickEngagement();
      pageVisible = false;
    } else {
      lastActiveAt = Date.now();
      pageVisible = true;
    }
  });

  ['scroll', 'click', 'keydown', 'touchstart'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      if (!pageVisible) return;
      tickEngagement();
    }, { passive: true });
  });

  function sendEngagementOnce() {
    if (engagementSent) return;
    tickEngagement();
    if (totalEngagementMs < 10000) return;
    engagementSent = true;
    sendEvent('engagement_time', {
      engagement_time_msec: totalEngagementMs,
      non_interaction: true
    });
  }

  window.addEventListener('pagehide', sendEngagementOnce);
  window.addEventListener('beforeunload', sendEngagementOnce);

  // --- Calculator helpers ---
  window.trackCalculatorEvent = function (eventName, eventParams) {
    var defaultParams = {
      event_category: 'Calculator',
      non_interaction: true,
      calculator_source: 'legacy'
    };
    sendEvent(eventName, Object.assign({}, defaultParams, eventParams || {}));
  };

  window.trackCalculatorSize = function (width, height, unit, quantity) {
    debounce('calc_size', function () {
      trackCalculatorEvent('calculator_size_change', {
        event_label: 'Size Input',
        width: width,
        height: height,
        unit: unit,
        quantity: quantity
      });
    }, 4000);
  };

  window.trackCalculatorMaterial = function (materialType, materialValue) {
    debounce('calc_mat_' + materialType, function () {
      trackCalculatorEvent('calculator_material_selection', {
        event_label: 'Material Selection',
        material_type: materialType,
        material_value: materialValue
      });
    }, 3000);
  };

  var lastCalculationKey = Object.create(null);

  function calculation(source, totalCost, totalArea, productId, details, configKey) {
    if (!Number.isFinite(totalCost) || totalCost <= 0) return;
    var slot = source + '|' + window.location.pathname;
    var key = JSON.stringify([productId || '', configKey, Math.round(totalCost * 100), totalArea || 0]);
    if (key === lastCalculationKey[slot]) return;
    lastCalculationKey[slot] = key;
    window.trackCalculatorEvent('calculator_calculation', Object.assign({
      event_label: 'Price Calculated',
      calculator_source: source,
      total_cost: totalCost,
      total_area: totalArea || 0,
      product_id: productId || '',
      value: Math.round(totalCost)
    }, details || {}));
  }

  window.trackCalculatorCalculation = function (totalCost, totalArea, selections, productId, configKey) {
    debounce('calc_run_' + (productId || ''), function () {
      calculation('legacy', totalCost, totalArea, productId, {
        glass_type: (selections && selections.glass) || 'unknown',
        coating_type: (selections && selections.coating) || 'unknown',
        lock_type: (selections && selections.lock) || 'unknown',
        has_mesh: !!(selections && selections.mesh)
      }, configKey || JSON.stringify(selections || {}));
    }, 1500);
  };

  /** Legacy calculator types where the mobile bar is the only calculation observer. */
  window.trackLiveEstimateCalculated = function (totalCost, totalArea, productId) {
    calculation('legacy', totalCost, totalArea, productId);
  };

  window.trackMatchedCalculatorCalculation = function (result) {
    if (!result || !result.product_id || !result.config_key) return;
    calculation('weos', result.total_cost, result.total_area, result.product_id, {
      product_name: result.product_name,
      layout: result.layout
    }, result.config_key);
  };

  window.trackEstimateEvent = function (eventName, params) {
    var base = {
      event_category: 'Project Estimate',
      page_path: typeof window !== 'undefined' && window.location ? window.location.pathname : '',
      non_interaction: !(params && params.non_interaction === false)
    };
    sendEvent(eventName, Object.assign(base, params || {}));
  };

  // Gate calculators report authoritative outcomes, not initial/default renders or clicks.
  function ironContext() {
    var match = /^\/products\/iron-gates\/([a-z0-9-]+)(?:\.html)?\/?$/.exec(window.location.pathname);
    if (!match) return null;
    return {
      product_id: match[1], calculator_source: 'iron_works',
      calculator_surface: window.parent !== window && new URLSearchParams(window.location.search).get('wm_source') === 'calculator_hub' ? 'calculator_hub' : 'product_page'
    };
  }

  window.createIronCalculatorTracking = function (root) {
    var context = ironContext();
    if (!context || !root) return;
    var engaged = false, lastKey;
    var savedEstimateIds = new Set();
    var win = root.ownerDocument;
    function onIntent(event) {
      var target = event.target;
      if (!event.isTrusted || !target || typeof target.closest !== 'function') return;
      if (event.type === 'click') {
        if (target.closest('[data-ig-preset],[data-ig-colour],[data-ig-finish-swatch],[data-swing-pattern],[data-mixed-photo-pattern]')) engaged = true;
      } else if (root.contains(target) && target.closest('form')) engaged = true;
    }
    ['input', 'change', 'submit', 'click'].forEach(function (event) { win.addEventListener(event, onIntent, true); });
    return {
      result: function (configuration, total, previewOnly) {
        try {
          if (!engaged || (!previewOnly && (!Number.isFinite(total) || total <= 0))) return;
          var key = JSON.stringify([configuration, total, !!previewOnly]);
          if (key === lastKey) return;
          lastKey = key;
          window.trackCalculatorEvent(previewOnly ? 'calculator_preview_ready' : 'calculator_calculation', Object.assign({}, context, previewOnly
            ? {event_label: 'Design Preview Ready'}
            : {event_label: 'Price Calculated', total_cost: total, value: Math.round(total)}));
        } catch (_) { /* Analytics must never interrupt estimating. */ }
      },
      saved: function (stored, updated, totalItems) {
        try {
          if (!stored || !Number.isFinite(stored.exactAmount) || stored.exactAmount <= 0) return;
          if (totalItems == null) totalItems = window.WoodenMaxQuoteStore?.list()?.length;
          if (updated) {
            window.trackEstimateEvent('estimate_item_updated', Object.assign({}, context, {estimate_item_count: totalItems, non_interaction: false}));
            return;
          }
          window.trackEstimateItemSaved(1, {totalItems: totalItems, amount: stored.exactAmount, context: context});
          // The Iron Gates conversion is a successful priced save, not a view,
          // a price preview, a pending estimate, an edit or an enquiry.
          if (typeof stored.itemId !== 'string' || !stored.itemId || savedEstimateIds.has(stored.itemId)) return;
          savedEstimateIds.add(stored.itemId);
          sendEvent('iron_gate_estimate_saved', {
            calculator_source: context.calculator_source,
            calculator_surface: context.calculator_surface,
            product_id: context.product_id
          });
        } catch (_) { /* Analytics must never interrupt quote storage. */ }
      }
    };
  };

  window.trackEstimateItemSaved = function (addedCount, meta) {
    trackEstimateEvent('estimate_item_saved', Object.assign({
      event_label: 'Configuration Saved',
      items_added: addedCount || 1,
      estimate_item_count: meta && meta.totalItems,
      product_name: meta && meta.productName,
      total_amount: meta && meta.amount,
      non_interaction: false,
      value: meta && meta.amount ? Math.round(meta.amount) : 0
    }, meta && meta.context));
    sendEvent('calculator_save_configuration', Object.assign({
      event_category: 'Project Estimate',
      event_label: 'Configuration Saved',
      items_added: addedCount || 1,
      estimate_item_count: meta && meta.totalItems,
      product_name: meta && meta.productName,
      total_amount: meta && meta.amount,
      value: meta && meta.amount ? Math.round(meta.amount) : 0,
      non_interaction: false
    }, meta && meta.context));
  };

  window.trackEstimateOpened = function (itemCount) {
    trackEstimateEvent('estimate_opened', {
      event_label: 'Project Estimate Opened',
      estimate_item_count: itemCount || 0,
      non_interaction: false
    });
  };

  window.trackEstimatePdfDownload = function (itemCount, totalInr, source, context) {
    window.trackEstimateEvent('calculator_pdf_download', Object.assign({
      event_label: 'Quote PDF Download Clicked',
      estimate_item_count: itemCount || 0,
      total_amount: totalInr || 0,
      calculator_source: source || 'unknown',
      non_interaction: false,
      value: Math.round(totalInr || 0)
    }, context));
  };

  /** After email API success only. The request token never leaves the browser. */
  window.trackCalculatorFormSubmit = function (formType, hasPrice, requestToken) {
    if (!firstSuccess(requestToken)) return;
    window.trackCalculatorEvent('calculator_quote_submit', {
      event_label: 'Form Submitted',
      form_type: formType,
      has_price: !!hasPrice,
      non_interaction: false
    });
    trackLeadConversion(formType || 'calculator_quote', {
      has_price: hasPrice ? 1 : 0, calculator_source: 'legacy'
    }, requestToken);
  };

  window.trackContactFormSubmit = function (extra) {
    trackLeadConversion('contact_form', extra || {});
  };

  window.trackEstimateItemRemoved = function (itemCount) {
    trackEstimateEvent('estimate_item_removed', {
      estimate_item_count: itemCount || 0,
      non_interaction: false
    });
  };

  window.trackEstimatePrint = function (kind, itemCount, totalInr) {
    trackEstimateEvent('estimate_print', {
      event_label: kind === 'payment_receipt' ? 'Payment Receipt Print' : 'Quote PDF Print',
      print_kind: kind || 'quote_pdf',
      estimate_item_count: itemCount || 0,
      total_amount: totalInr || 0,
      non_interaction: false
    });
  };

  window.trackEstimateShare = function (channel, itemCount) {
    trackEstimateEvent('estimate_share', {
      event_label: channel === 'whatsapp' ? 'WhatsApp Share' : 'Email Share',
      share_channel: channel || 'unknown',
      estimate_item_count: itemCount || 0,
      non_interaction: false
    });
  };

  var seenCalcViews = Object.create(null);

  function calculatorView(source, productId, productName) {
    if (!productId) return;
    var key = source + '|' + productId;
    if (seenCalcViews[key]) return;
    seenCalcViews[key] = true;
    window.trackCalculatorEvent('calculator_view', {
      event_label: 'Calculator Opened',
      calculator_source: source,
      product_id: productId,
      product_name: productName
    });
  }

  window.trackCalculatorPageView = function (productId, productName) {
    calculatorView('legacy', productId, productName);
  };

  window.trackMatchedCalculatorView = function (productId, productName) {
    calculatorView('weos', productId, productName);
  };

  /** Only a successful, intentional exact-price enquiry is a lead here. */
  window.trackMobileLeadSubmit = function (intent, itemCount, requestToken, source) {
    if (intent !== 'exact' || !firstSuccess(requestToken)) return;
    var params = { wm_intent: intent, wm_items: itemCount, calculator_source: source || 'legacy' };
    window.trackCalculatorEvent('calculator_mobile_submit', Object.assign({ non_interaction: false }, params));
    trackLeadConversion('calc_exact_price', params, requestToken);
  };

  window.trackContactPageContext = function (intent, source) {
    sendEvent('contact_page_view', {
      event_category: 'Contact',
      wm_intent: intent || 'general',
      wm_source: source || 'direct',
      non_interaction: true
    });
  };
})();
