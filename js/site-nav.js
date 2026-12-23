/*!
 * js/site-nav.js — single source of truth for the WoodenMax top navigation.
 *
 * Desktop: logo + category carousel + utility links + CTA.
 * Mobile:  logo + burger → right-side drawer with hub accordions + all product pages.
 *
 * Requires js/nav-tree.js (window.WM_NAV_TREE) loaded before this script.
 */
(function () {
  'use strict';

  // Prevent CSS smooth-scroll from animating refresh restoration before nav mounts.
  try { document.documentElement.style.setProperty('scroll-behavior', 'auto'); } catch (eScroll0) { /* ignore */ }

  var BRAND_LOGO   = '/images/woodenmax-logo.webp';
  var BRAND_NAME   = 'WoodenMax';
  var BRAND_PHONE  = '+91 78953 28080';
  var BRAND_HREF_CONTACT = '/contact';
  var BRAND_HREF_HOME    = '/';

  var CATEGORIES = [
    { slug: 'aluminium-windows',  label: 'Aluminium',  href: '/products/aluminium-windows' },
    { slug: 'telescope-windows',  label: 'Telescope',  href: '/products/telescope-windows' },
    { slug: 'folding-systems',    label: 'Folding',    href: '/products/folding-systems'   },
    { slug: 'pergola',            label: 'Pergola',    href: '/products/pergola' },
    { slug: 'metal-louvers',      label: 'Louvers',    href: '/products/metal-louvers'     },
    { slug: 'mirror-profiles',    label: 'Mirrors',    href: '/products/mirror-profiles/'   },
    { slug: 'shower-partitions',  label: 'Shower',     href: '/products/shower-partitions' },
    { slug: 'elevation-cladding', label: 'Elevation',  href: '/products/elevation-cladding'},
    { slug: 'glass-elevation',    label: 'Glass',      href: '/products/glass-elevation'   },
    { slug: 'glass-railing',      label: 'Railing',    href: '/products/glass-railing'     },
    { slug: 'grills',             label: 'Grills',     href: '/products/grills'            },
    { slug: 'iron-gates',         label: 'Iron Works', href: '/products/iron-gates'        }
  ];

  var UTILITY = [
    { label: 'Window Calculator', href: '/aluminium-window-price-calculator', cls: 'nav-link-secondary' },
    { label: 'Calculators', href: '/calculators',                 cls: 'nav-link-secondary' },
    { label: 'Blog',        href: '/blog',                        cls: 'nav-link-secondary' },
    { label: 'About',       href: '/about',                       cls: 'nav-link-secondary' },
    { label: 'Partner Program', href: '/partner',                cls: 'nav-link-secondary' }
  ];

  var NAV_TREE = window.WM_NAV_TREE || null;

  // Iron Works are made-to-order catalogue entries, maintained independently of the
  // shopping feed and available even while a browser retains an older nav-tree.js.
  var IRON_WORKS_HUB = {
    slug: 'iron-gates', label: 'Iron Works', href: '/products/iron-gates',
    children: [
      { label: 'All iron gates and privacy screens', href: '/products/iron-gates' },
      { label: 'Sliding iron gate', href: '/products/iron-gates/sliding-iron-gate' },
      { label: 'Sliding + swing gate', href: '/products/iron-gates/sliding-swing-iron-gate' },
      { label: 'Single swing gate', href: '/products/iron-gates/iron-entrance-door' },
      { label: 'Double swing gate', href: '/products/iron-gates/double-swing-iron-gate' },
      { label: 'Folding privacy gate', href: '/products/iron-gates/folding-privacy-gate' },
      { label: 'Bi-fold iron door', href: '/products/iron-gates/bifold-iron-door' },
      { label: 'Collapsible iron gate', href: '/products/iron-gates/collapsible-iron-gate' },
      { label: 'CNC mixed-louver gate', href: '/products/iron-gates/cnc-mixed-louver-iron-gate' },
      { label: 'CNC privacy gate', href: '/products/iron-gates/cnc-louver-privacy-gate' },
      { label: 'Vertical privacy screen', href: '/products/iron-gates/vertical-privacy-screen' },
      { label: 'Horizontal privacy screen', href: '/products/iron-gates/horizontal-privacy-screen' }
    ]
  };

  /**
   * Navigation emits root-absolute URLs only. There is deliberately no
   * path-depth prefix calculation here: the old ../ logic produced a different
   * target depending on which URL the page happened to be served at, which is
   * how duplicate crawl paths were being generated. This only guarantees a
   * leading slash for internal links.
   */
  function url (href) {
    if (!href) return '#';
    if (/^(?:[a-z]+:|\/\/|tel:|mailto:|#|\/)/i.test(href)) return href;
    return '/' + href.replace(/^\.\/+/, '');
  }

  function normPath (p) {
    return String(p || '')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .replace(/\.html$/i, '')
      .replace(/\/+$/, '')
      .toLowerCase();
  }

  function currentPagePath () {
    return normPath(window.location.pathname);
  }

  function isActiveHref (href) {
    var target = normPath(href);
    var cur = currentPagePath();
    if (!target) return false;
    if (cur === target) return true;
    if (cur.indexOf(target + '/') === 0) return false;
    return false;
  }

  function detectActiveSlug () {
    var path = window.location.pathname.toLowerCase();
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (path.indexOf('/' + CATEGORIES[i].slug) !== -1) return CATEGORIES[i].slug;
    }
    return null;
  }

  function hubHasActiveChild (hub) {
    if (!hub || !hub.children) return false;
    for (var i = 0; i < hub.children.length; i++) {
      if (isActiveHref(hub.children[i].href)) return true;
    }
    return false;
  }

  function listHasActiveChild (items) {
    if (!items) return false;
    for (var i = 0; i < items.length; i++) {
      if (isActiveHref(items[i].href)) return true;
    }
    return false;
  }

  function isCitySectionActive () {
    var cur = currentPagePath();
    if (cur.indexOf('city/') === 0) return true;
    if (/aluminium-window-price-(bangalore|delhi|mumbai|pune|hyderabad|jaipur|chandigarh|vijayawada|visakhapatnam|warangal)$/.test(cur)) return true;
    if (/glass-elevation-price-(bangalore|delhi|mumbai|pune|hyderabad|jaipur|chandigarh|vijayawada|visakhapatnam|warangal)$/.test(cur)) return true;
    if (/louver-price-(delhi|hyderabad|jaipur)$/.test(cur)) return true;
    if (/led-mirror-profile-(delhi|hyderabad)$/.test(cur)) return true;
    return false;
  }

  function isBlogSectionActive () {
    var cur = currentPagePath();
    return cur === 'blog' || cur.indexOf('blog/') === 0;
  }

  var drawerIcons = {"home":"<path d=\"m3 11 9-8 9 8M5.5 9.5V21h13V9.5M10 21v-6h4v6\"/>","rail":"<path d=\"M3 5h18M3 20h18M5 5v15M19 5v15M9 8v12M15 8v12\"/>","pergola":"<path d=\"M3 8h18M4 8v13M20 8v13M2 8l5-5h15l-5 5M9 3 5 8M14 3 10 8M18 3l-4 5\"/>","louver":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"m6 7 12 3M6 11l12 3M6 15l12 3\"/>","cnc":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M8 7h.01M16 7h.01M12 12h.01M8 17h.01M16 17h.01\" stroke-width=\"3.5\"/>","shower":"<path d=\"M3 21V3h18v18H3Zm9-18v18M16 11v3M6 8h3M7.5 9.5v3\"/>","location":"<path d=\"M20 10c0 5.5-8 11-8 11S4 15.5 4 10a8 8 0 1 1 16 0Z\"/><circle cx=\"12\" cy=\"10\" r=\"2.5\"/>","blog":"<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M8 8h8M8 12h8M8 16h5\"/>","contact":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"3\"/><path d=\"m4 7 8 6 8-6\"/>","close":"<path d=\"m6 6 12 12M18 6 6 18\"/>","search":"<circle cx=\"10.5\" cy=\"10.5\" r=\"6.5\"/><path d=\"m16 16 4 4\"/>","window":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"1\"/><path d=\"M12 3v18M3 12h18\"/>","fold":"<path d=\"m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16\"/>","mirror":"<rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"5\"/><path d=\"m8 12 7-7m-6 11 6-6\"/>","gate":"<path d=\"M3 3v18M21 3v18M3 8h18M3 19h18M7 8v11M12 8v11M17 8v11\"/>","glass":"<rect x=\"3\" y=\"3\" width=\"18\" height=\"18\"/><path d=\"m6 15 9-9m-5 12 8-8\"/>","calculator":"<rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"2\"/><path d=\"M8 6h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 4h2m4 0h2\"/>"};
  function drawerIcon(slug) {
    var k = ({'aluminium-windows':'window','telescope-windows':'window','folding-systems':'fold','pergola':'pergola','metal-louvers':'louver','mirror-profiles':'mirror','shower-partitions':'shower','elevation-cladding':'cnc','glass-elevation':'glass','glass-railing':'rail','grills':'gate','iron-gates':'gate','cities':'location','blog':'blog'})[slug] || (String(slug).includes('calculator')?'calculator':String(slug).includes('contact')?'contact':String(slug).includes('blog')?'blog':'home');
    return '<svg class="wm-glass-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+drawerIcons[k]+'</svg>';
  }

  function buildDrawerAccordion (opts) {
    var expanded = opts.expanded;
    var panelId = opts.panelId;
    var children = (opts.children || []).map(function (child) {
      var activeCls = isActiveHref(child.href) ? ' is-active' : '';
      return '<a class="wm-drawer-link' + activeCls + '" href="' + url(child.href) + '">' + child.label + '</a>';
    }).join('');

    return (
      '<div class="wm-drawer-hub' + (expanded ? ' is-open' : '') + '" data-slug="' + opts.slug + '">' +
        '<button type="button" class="wm-drawer-hub-toggle" aria-expanded="' + (expanded ? 'true' : 'false') + '" aria-controls="' + panelId + '">' +
          drawerIcon(opts.slug) + '<span class="wm-drawer-hub-label">' + opts.label + '</span>' +
          '<svg class="wm-drawer-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>' +
        '</button>' +
        '<div class="wm-drawer-hub-panel" id="' + panelId + '"' + (expanded ? '' : ' hidden') + '>' + children + '</div>' +
      '</div>'
    );
  }

  function buildMobileDrawerHtml (activeSlug) {
    var hubs = (NAV_TREE && NAV_TREE.hubs) ? NAV_TREE.hubs.slice() : CATEGORIES.map(function (c) {
      return { slug: c.slug, label: c.label, href: c.href, children: [{ label: c.label, href: c.href }] };
    });
    // Keep this entry near the top of the scrolling drawer, with all known products
    // even when a visitor still has an older copy of the catalogue tree.
    var listedIron = hubs.find(function (hub) { return hub.slug === IRON_WORKS_HUB.slug; });
    var ironLinks = IRON_WORKS_HUB.children.slice();
    ((listedIron && listedIron.children) || []).forEach(function (child) {
      if (!ironLinks.some(function (link) { return normPath(link.href) === normPath(child.href); })) ironLinks.push(child);
    });
    hubs = hubs.filter(function (hub) { return hub.slug !== IRON_WORKS_HUB.slug; });
    var telescope = hubs.findIndex(function (hub) { return hub.slug === 'telescope-windows'; });
    hubs.splice(telescope < 0 ? 0 : telescope + 1, 0, {
      slug: IRON_WORKS_HUB.slug,
      label: IRON_WORKS_HUB.label,
      href: IRON_WORKS_HUB.href,
      children: ironLinks
    });
    var cityLinks = (NAV_TREE && NAV_TREE.cities) ? NAV_TREE.cities : [];
    var blogLinks = (NAV_TREE && NAV_TREE.blog) ? NAV_TREE.blog : [{ label: 'All blog posts', href: '/blog' }];
    var siteLinks = (NAV_TREE && NAV_TREE.site) ? NAV_TREE.site : UTILITY.concat([
      { label: 'Warranty', href: '/policies/warranty-policy' },
      { label: 'GST & Transport', href: '/policies/gst-transport-policy' }
    ]);

    var hubHtml = hubs.map(function (hub) {
      return buildDrawerAccordion({
        slug: hub.slug,
        label: hub.label,
        panelId: 'wmHubPanel-' + hub.slug,
        expanded: hub.slug === activeSlug || hubHasActiveChild(hub),
        children: hub.children || []
      });
    }).join('');

    var citiesHtml = cityLinks.length ? buildDrawerAccordion({
      slug: 'cities',
      label: 'Cities & local rates',
      panelId: 'wmHubPanel-cities',
      expanded: isCitySectionActive(),
      children: cityLinks
    }) : '';

    var blogHtml = buildDrawerAccordion({
      slug: 'blog',
      label: 'Blog & guides',
      panelId: 'wmHubPanel-blog',
      expanded: isBlogSectionActive(),
      children: blogLinks
    });

    var siteHtml = siteLinks.map(function (link) {
      var activeCls = isActiveHref(link.href) ? ' is-active' : '';
      return '<a class="wm-drawer-link wm-drawer-link--site' + activeCls + '" href="' + url(link.href) + '">' + drawerIcon(link.href) + '<span>'+link.label+'</span></a>';
    }).join('');

    return (
      '<div class="wm-drawer-backdrop" id="wmDrawerBackdrop" hidden aria-hidden="true"></div>' +
      '<aside class="wm-drawer" id="wmMobileDrawer" hidden inert role="dialog" aria-modal="true" aria-hidden="true" aria-label="Site menu">' +
        '<div class="wm-drawer-head">' +
          '<span class="wm-drawer-mark"><img src="' + BRAND_LOGO + '" alt=""></span><div class="wm-drawer-head-text">' +
            '<span class="wm-drawer-kicker">WoodenMax</span>' +
            '<span class="wm-drawer-title">Browse products</span>' +
          '</div>' +
          '<button type="button" class="wm-drawer-close" id="wmDrawerClose" aria-label="Close menu">' +
            '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>' +
          '</button>' +
        '</div>' +
        '<label class="wm-drawer-search">' + drawerIcon('search').replace(drawerIcons.home, drawerIcons.search) + '<input type="search" id="wmDrawerSearch" aria-label="Search products and pages" placeholder="Search products"></label>' + '<div class="wm-drawer-scroll">' +
          '<div class="wm-drawer-section">' +
            '<div class="wm-drawer-heading">Product categories</div>' +
            '<div class="wm-drawer-accordions">' + hubHtml + '</div>' +
          '</div>' +
          '<div class="wm-drawer-section">' +
            '<div class="wm-drawer-heading">Cities &amp; blog</div>' +
            '<div class="wm-drawer-accordions">' + citiesHtml + blogHtml + '</div>' +
          '</div>' +
          '<div class="wm-drawer-section">' +
            '<div class="wm-drawer-heading">Site pages</div>' +
            siteHtml +
          '</div>' +
          '<a class="wm-drawer-cta" href="' + url(BRAND_HREF_CONTACT) + '?intent=site-visit&amp;source=nav-mobile">Request a quote</a>' +
          '<a class="wm-drawer-call" href="tel:+917895328080">' + BRAND_PHONE + '</a>' +
        '</div>' +
      '</aside>'
    );
  }

  function buildHtml () {
    var activeSlug = detectActiveSlug();

    var catItems = CATEGORIES.map(function (c) {
      var activeCls = (c.slug === activeSlug) ? ' active' : '';
      return '<a href="' + url(c.href) + '" class="cat-item' + activeCls + '" data-slug="' + c.slug + '"' +
        (activeCls ? ' aria-current="location"' : '') + '>' + c.label + '</a>';
    }).join('');

    var utilHtml = UTILITY.map(function (u) {
      return '<a href="' + url(u.href) + '" class="' + (u.cls || 'nav-link') + '">' + u.label + '</a>';
    }).join('');

    return (
      '<nav class="wm-navbar" id="wmNavbar" role="navigation" aria-label="Main navigation">' +
        '<div class="wm-navbar-inner container">' +
          '<a class="wm-logo" href="' + BRAND_HREF_HOME + '" aria-label="' + BRAND_NAME + ' — home">' +
            '<img src="' + url(BRAND_LOGO) + '" alt="' + BRAND_NAME + ' logo" width="36" height="36" loading="eager" decoding="async">' +
            '<span class="wm-logo-text">' + BRAND_NAME + '</span>' +
          '</a>' +

          '<div class="wm-cats-wrap wm-category-ribbon" role="group" aria-label="Product categories">' +
            '<button type="button" class="wm-cat-arrow wm-cat-prev" id="wmCatPrev" aria-label="Previous category" aria-controls="wmCats">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>' +
            '</button>' +
            '<div class="wm-cats" id="wmCats">' + catItems + '</div>' +
            '<button type="button" class="wm-cat-arrow wm-cat-next" id="wmCatNext" aria-label="Next category" aria-controls="wmCats">' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>' +
            '</button>' +
          '</div>' +

          '<div class="wm-utility">' + utilHtml + '</div>' +

          '<a class="wm-cta" href="' + url(BRAND_HREF_CONTACT) + '?intent=site-visit&amp;source=nav">' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>' +
            ' Request a quote' +
          '</a>' +

          '<button type="button" class="wm-burger" id="wmBurger" aria-label="Open menu" aria-expanded="false" aria-controls="wmMobileDrawer">' +
            '<svg id="wmBurgerOpen"  width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>' +
            '<svg id="wmBurgerClose" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:none;"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>' +
          '</button>' +
        '</div>' +
      '</nav>' +
      buildMobileDrawerHtml(activeSlug)
    );
  }

  function purgeLegacyNav () {
    var legacy = document.querySelectorAll(
      'nav.navbar, header.site-header, .wm-navbar, .wm-drawer, .wm-drawer-backdrop, ' +
      '#mobileMenu, .mobile-menu, #mobileToggle, .mobile-toggle, .mobile-menu-overlay'
    );
    legacy.forEach(function (n) { n.parentNode && n.parentNode.removeChild(n); });
  }

  function focusDrawerTrigger (burger, drawer) {
    if (!burger || typeof burger.focus !== 'function') return;
    var active = document.activeElement;
    if (drawer && active && drawer.contains(active) && typeof active.blur === 'function') {
      try { active.blur(); } catch (eBlur) { /* ignore */ }
    }
    try { burger.focus({ preventScroll: true }); }
    catch (eFocus) {
      try { burger.focus(); } catch (eFocus2) { /* ignore */ }
    }
  }

  var drawerLock = null, drawerHideTimer = 0;
  function setDrawerOpen (open, root) {
    var drawer = root.querySelector('#wmMobileDrawer'), backdrop = root.querySelector('#wmDrawerBackdrop');
    var burger = root.querySelector('#wmBurger'), openIcon = root.querySelector('#wmBurgerOpen'), closeIcon = root.querySelector('#wmBurgerClose');
    if (!drawer || !backdrop || !burger || (open && !window.matchMedia('(max-width: 900px)').matches)) return;
    if (open === (burger.getAttribute('aria-expanded')==='true')) return;
    clearTimeout(drawerHideTimer);
    if (open) {
      drawerLock={y:window.scrollY||0,position:document.body.style.position,top:document.body.style.top,left:document.body.style.left,right:document.body.style.right,width:document.body.style.width,background:[]};
      drawer.removeAttribute('hidden');drawer.inert=false;drawer.setAttribute('aria-hidden','false');backdrop.removeAttribute('hidden');
      burger.setAttribute('aria-expanded','true');openIcon.style.display='none';closeIcon.style.display='';
      document.body.style.position='fixed';document.body.style.top='-'+drawerLock.y+'px';document.body.style.left='0';document.body.style.right='0';document.body.style.width='100%';
      document.body.classList.add('wm-nav-open');document.documentElement.classList.add('wm-nav-open');
      drawerLock.background=[...document.body.children].filter(x=>x!==drawer&&x!==backdrop&&x.tagName!=='SCRIPT').map(x=>[x,x.inert]);drawerLock.background.forEach(([x])=>x.inert=true);
      requestAnimationFrame(function(){if(burger.getAttribute('aria-expanded')==='true'){drawer.classList.add('is-visible');backdrop.classList.add('is-visible');root.querySelector('#wmDrawerClose')?.focus({preventScroll:true});}});
    } else {
      drawer.classList.remove('is-visible');backdrop.classList.remove('is-visible');
      burger.setAttribute('aria-expanded','false');openIcon.style.display='';closeIcon.style.display='none';
      if(drawerLock){drawerLock.background.forEach(([x,inert])=>x.inert=inert);var y=drawerLock.y;for(var p of ['position','top','left','right','width'])document.body.style[p]=drawerLock[p];drawerLock=null;document.body.classList.remove('wm-nav-open');document.documentElement.classList.remove('wm-nav-open');window.scrollTo({top:y,behavior:'instant'});}
      if(window.matchMedia('(max-width: 900px)').matches)focusDrawerTrigger(burger,drawer);
      drawer.inert=true;drawer.setAttribute('aria-hidden','true');
      var search=root.querySelector('#wmDrawerSearch');if(search&&search.value){search.value='';search.dispatchEvent(new Event('input'));}
      drawerHideTimer=window.setTimeout(function(){if(burger.getAttribute('aria-expanded')!=='true'){drawer.hidden=true;backdrop.hidden=true;}},280);
    }
  }

  function wireInteractivity (root) {
    var cats   = root.querySelector('#wmCats');
    var prev   = root.querySelector('#wmCatPrev');
    var next   = root.querySelector('#wmCatNext');
    var burger = root.querySelector('#wmBurger');
    var drawer = root.querySelector('#wmMobileDrawer');
    var backdrop = root.querySelector('#wmDrawerBackdrop');
    var closeBtn = root.querySelector('#wmDrawerClose');

    if (cats && prev && next) {
      var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      var originals = Array.prototype.slice.call(cats.querySelectorAll('.cat-item'));
      var repeats = [], settledTimer, queuedTarget, pulse = false, intentUntil = 0;
      var copiesOnLeft = [], copiesOnRight = [];
      function makeCopy (item) {
        var copy = item.cloneNode(true);
        copy.setAttribute('aria-hidden', 'true');
        copy.removeAttribute('aria-current');
        copy.setAttribute('tabindex', '-1');
        copy.setAttribute('data-ribbon-repeat', '');
        repeats.push(copy);
        return copy;
      }
      function center (item) {
        var measure = item.getBoundingClientRect();
        return measure.left - cats.getBoundingClientRect().left + cats.scrollLeft +
          (measure.width - cats.clientWidth) / 2;
      }
      function rebase () {
        if (!copiesOnRight.length || !cats.clientWidth) return;
        var first = center(originals[0]), period = center(copiesOnRight[0]) - first;
        if (!(period > 1)) return;
        var pos = cats.scrollLeft - first;
        if (pos >= period - .75 || pos < -.75) {
          var offset = ((pos % period) + period) % period;
          cats.scrollLeft = Math.round(first + (offset > period - .75 ? 0 : offset));
        }
      }
      var touchedRibbon = false;
      function alignOpening () {
        if (touchedRibbon || !originals.length || !repeats.length || !cats.clientWidth) return;
        var activeItem = originals.find(function (item) { return item.classList.contains('active'); });
        cats.scrollLeft = Math.round(center(activeItem || originals[0]));
      }
      function prepare () {
        if (!cats.clientWidth || !originals.length) return;
        if (!repeats.length && cats.scrollWidth > cats.clientWidth + 4) {
          var left = document.createDocumentFragment(), right = document.createDocumentFragment();
          originals.forEach(function (item) {
            var before = makeCopy(item), after = makeCopy(item);
            copiesOnLeft.push(before); copiesOnRight.push(after);
            left.appendChild(before); right.appendChild(after);
          });
          cats.insertBefore(left, cats.firstChild); cats.appendChild(right);
          cats.setAttribute('data-ribbon-loop', '');
          alignOpening();
        }
        prev.disabled = next.disabled = !repeats.length;
      }
      function scheduleSettle () {
        clearTimeout(settledTimer);
        settledTimer = window.setTimeout(function () {
          queuedTarget = null;
          var giveFeedback = pulse;
          pulse = false;
          rebase(); // move by one identical cycle without a visible jump
          if (giveFeedback && typeof navigator.vibrate === 'function') {
            try { navigator.vibrate(9); } catch (_) { /* No usable vibration on this device. */ }
          }
        }, Math.max(160, intentUntil - Date.now()));
      }
      function step (dir) {
        prepare();
        touchedRibbon = true;
        if (!repeats.length) return;
        if (queuedTarget == null) rebase();
        var position = queuedTarget == null ? cats.scrollLeft : queuedTarget;
        var points = copiesOnLeft.concat(originals, copiesOnRight).map(center).filter(function (point) {
          return point >= 0 && point <= cats.scrollWidth - cats.clientWidth;
        });
        if (dir < 0) points.reverse();
        var target = points.find(function (point) {
          return dir > 0 ? point > position + 3 : point < position - 3;
        });
        if (target == null) return;
        queuedTarget = target;
        pulse = true;
        intentUntil = Date.now() + (reduceMotion.matches ? 0 : 275);
        cats.scrollTo({left: Math.round(target), behavior:reduceMotion.matches ? 'instant' : 'smooth'});
        scheduleSettle();
      }
      function armScroll () { touchedRibbon = true; pulse = true; queuedTarget = null; scheduleSettle(); }
      prev.addEventListener('click', function () { step(-1); });
      next.addEventListener('click', function () { step(1); });
      cats.addEventListener('keydown', function (event) {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault(); step(event.key === 'ArrowRight' ? 1 : -1);
        }
      });
      cats.addEventListener('wheel', function (event) {
        if (Math.abs(event.deltaX) > 1 || event.shiftKey) armScroll();
      }, {passive:true});
      cats.addEventListener('touchmove', armScroll, {passive:true});
      cats.addEventListener('scroll', function () {
        if (pulse) scheduleSettle();
      }, {passive:true});
      cats.addEventListener('pointerdown', function () { touchedRibbon = true; }, {passive:true});
      cats.addEventListener('focusin', function () { touchedRibbon = true; });
      window.addEventListener('resize', function () { queuedTarget = null; prepare(); if (touchedRibbon) rebase(); else alignOpening(); });
      prepare();
      window.requestAnimationFrame(function () { window.requestAnimationFrame(alignOpening); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(alignOpening);
    }

    function closeDrawer () { setDrawerOpen(false, root); }
    function openDrawer () { setDrawerOpen(true, root); }

    if (burger && drawer) {
      burger.addEventListener('click', function () {
        if (burger.getAttribute('aria-expanded') !== 'true') openDrawer();
        else closeDrawer();
      });
    }
    if (closeBtn) {
      closeBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
      closeBtn.addEventListener('click', closeDrawer);
    }
    if (backdrop) {
      backdrop.addEventListener('mousedown', function (e) { e.preventDefault(); });
      backdrop.addEventListener('click', closeDrawer);
    }

    window.matchMedia('(max-width: 900px)').addEventListener('change',function(e){if(!e.matches)closeDrawer();});
    document.addEventListener('keydown', function(e){
      if(!document.body.classList.contains('wm-nav-open'))return;
      if(e.key==='Escape'){e.preventDefault();closeDrawer();}
      if(e.key==='Tab'&&drawer){var f=[...drawer.querySelectorAll('a,button,input')].filter(x=>x.getClientRects().length && !x.closest('[hidden]'));var i=f.indexOf(document.activeElement);if(e.shiftKey&&i===0){e.preventDefault();f.at(-1)?.focus();}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0]?.focus();}}
    });

    if (drawer) {
      var search=root.querySelector('#wmDrawerSearch'), originalOpen=null;
      if(search)search.addEventListener('input',function(){
        var q=search.value.trim().toLowerCase(),hubs=[...drawer.querySelectorAll('.wm-drawer-hub')];
        if(q&&!originalOpen)originalOpen=hubs.map(x=>x.classList.contains('is-open'));
        hubs.forEach(function(hub,i){
          var toggle=hub.querySelector('.wm-drawer-hub-toggle'),panel=hub.querySelector('.wm-drawer-hub-panel'),links=[...panel.querySelectorAll('a')],groupMatch=toggle.textContent.toLowerCase().includes(q);
          links.forEach(a=>a.hidden=!!q&&!groupMatch&&!a.textContent.toLowerCase().includes(q));
          var has=groupMatch||links.some(a=>!a.hidden);hub.hidden=!!q&&!has;
          var expanded=q?has:originalOpen?originalOpen[i]:hub.classList.contains('is-open');
          hub.classList.toggle('is-open',expanded);toggle.setAttribute('aria-expanded',String(expanded));panel.hidden=!expanded;
        });
        drawer.querySelectorAll('.wm-drawer-link--site').forEach(a=>a.hidden=!!q&&!a.textContent.toLowerCase().includes(q));
        if(!q)originalOpen=null;
      });
      drawer.querySelectorAll('.wm-drawer-hub-toggle').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var hub = btn.closest('.wm-drawer-hub');
          var panel = hub && hub.querySelector('.wm-drawer-hub-panel');
          if (!hub || !panel) return;
          var open = hub.classList.toggle('is-open');
          btn.setAttribute('aria-expanded', open ? 'true' : 'false');
          if (open) panel.removeAttribute('hidden');
          else panel.setAttribute('hidden', '');
        });
      });

      drawer.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', closeDrawer);
      });
    }
  }

  function init () {
    if (document.getElementById('wmNavbar')) return;

    var run = function () {
      purgeLegacyNav();

      var skel = document.getElementById('wmNavSkel');
      if (skel && skel.parentNode) skel.parentNode.removeChild(skel);

      var holder = document.createElement('div');
      holder.innerHTML = buildHtml();
      while (holder.firstChild) {
        if (document.body.firstChild) document.body.insertBefore(holder.firstChild, document.body.firstChild);
        else document.body.appendChild(holder.firstChild);
      }

      // scroll-padding-top lives in css/site-nav.css so hash jumps don't reflow after JS sets it.
      document.body.classList.add('has-wm-navbar');

      wireInteractivity(document.body);
    };

    if (window.WMScrollStable && typeof window.WMScrollStable.around === 'function') {
      window.WMScrollStable.around(run);
    } else {
      var y = window.scrollY || window.pageYOffset || 0;
      run();
      try { window.scrollTo({ top: y, left: 0, behavior: 'auto' }); } catch (eY) { window.scrollTo(0, y); }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
