'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const version = '20261217-iron-ga4';

test('all twelve Iron Works products and hub use one website tag before event handlers', () => {
  const dir = path.join(__dirname, '..', 'products', 'iron-gates');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.html'));
  assert.equal(files.length, 12);
  ['products/iron-gates.html', ...files.map(f => 'products/iron-gates/' + f)].forEach(file => {
    const content = read(file);
    const tag = '/js/iron-works-ga4.js?v=' + version;
    const analyticsMatches = content.match(/\/js\/analytics\.js\?v=[^"'<>\s]+/g) || [];
    assert.equal(analyticsMatches.length, 1, file);
    const analytics = analyticsMatches[0];
    assert.ok(['/js/analytics.js?v=20261217-iron-ga4', '/js/analytics.js?v=20261221-iron-estimate-event'].includes(analytics), file);
    assert.equal(content.split(tag).length, 2, file);
    assert.ok(content.indexOf(analytics) > content.indexOf(tag), file);
    assert.ok(content.indexOf(analytics) < content.indexOf('</head>'), file);
    assert.doesNotMatch(content, /googletagmanager\.com\/gtag\/js/);
  });
});

test('direct traffic gets one GA4 page setup; an embedded calculator gets events without another pageview', () => {
  for (const embedded of [false,true]) {
    const loaded=[];
    const window={};window.self=window;window.top=embedded?{}:window;
    const document={querySelector:()=>null,createElement:()=>({}),head:{appendChild:script=>loaded.push(script)}};
    for(let i=0;i<2;i++) vm.runInNewContext(read('js/iron-works-ga4.js'),{window,document});
    assert.equal(loaded.length,1);
    assert.equal(window.dataLayer[1][1], 'G-H3574PEDBK');
    assert.equal(window.dataLayer[1][2].send_page_view,!embedded);
    assert.equal(window.dataLayer[1][2].allow_ad_personalization_signals,false);
    window.gtag('event','calculator_calculation',{});
    assert.equal(window.dataLayer.filter(row=>row[0]==='event').length,1);
  }
});
