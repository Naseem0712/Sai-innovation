/* WoodenMax Iron Works: use the existing website stream, not the CutList account. */
(function (win, doc) {
  'use strict';

  var measurementId = 'G-H3574PEDBK';
  if (win.__wmIronGA4Ready || win['ga-disable-' + measurementId]) return;
  win.__wmIronGA4Ready = true;

  win.dataLayer = win.dataLayer || [];
  win.gtag = win.gtag || function () { win.dataLayer.push(arguments); };
  var embedded = win.self !== win.top;
  win.gtag('js', new Date());
  win.gtag('config', measurementId, {
    // The All Calculators parent already counts its own page view.
    // Calculator actions still go to GA4 from the embedded gate.
    send_page_view: !embedded,
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  });

  var src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
  if (doc.querySelector('script[src="' + src + '"]')) return;
  var script = doc.createElement('script');
  script.async = true;
  script.src = src;
  doc.head.appendChild(script);
})(window, document);
