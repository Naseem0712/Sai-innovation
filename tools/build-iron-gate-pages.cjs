#!/usr/bin/env node
/* Generates standalone static gate pages. No pricing feeds or existing URLs are changed. */
'use strict';
const fs=require('fs'), path=require('path');
const {schematic,dimensions}=require('../js/iron-gate-configurator.js');
const {drawing:swingDrawing}=require('../js/swing-gate-estimator.js');
const {elevation:mixedDrawing}=require('../js/mixed-gate-estimator.js');
const root=path.resolve(__dirname,'..'),origin='https://woodenmax.in',url='/products/iron-gates';
const swingGallery=[
 {
  "src": "/images/products/iron-gates/double-swing-ms-gate-horizontal-louvers-floral-cnc.webp",
  "title": "Double swing gate with horizontal louvers",
  "alt": "Two swing leaves combine horizontal MS louvers with narrow floral CNC-cut sheet panels at the sides.",
  "w": 800,
  "h": 993
 },
 {
  "src": "/images/products/iron-gates/double-swing-ms-gate-vertical-bars-geometric-infill.webp",
  "title": "Double swing gate with vertical bars",
  "alt": "Open vertical MS bars with a geometric centre motif. This open infill is for visibility, not privacy.",
  "w": 800,
  "h": 993
 },
 {
  "src": "/images/products/iron-gates/single-swing-ms-gate-floral-cnc-horizontal-bars.webp",
  "title": "Single swing gate with floral CNC panel",
  "alt": "A floral CNC-cut sheet panel beside horizontal bars and diamond mesh.",
  "w": 800,
  "h": 993
 },
 {
  "src": "/images/products/iron-gates/single-swing-ms-gate-floral-cnc-mesh-detail.webp",
  "title": "Single swing gate detail",
  "alt": "Another reference view of the floral CNC panel, horizontal infill and diamond mesh. The annotations in the reference are not fabrication specifications.",
  "w": 800,
  "h": 993
 }
];
const pages=[
 {id:'collapsible-iron-gate',name:'Collapsible Iron Gate',family:'Folding gates',type:'folding_door',infill:'grill',fold:'3:1',size:[10,7],
  presets:[[8,7],[10,7],[12,7]],orient:'vertical',gap:55,
  intro:'A multi-leaf folding steel gate for an opening where a long sliding pocket is not available. Preview an open-bar infill and compare which jamb should take most of the folded stack.',
  choose:'Choose this when the folding stack can sit safely at the side without narrowing a pathway. This is a hinged multi-leaf gate with folding panels, not a retracting scissor-lattice security shutter.',
  site:'Measure each jamb and mark the stack zone with the leaves at full opening. Keep handles, trailing edges and panel joints out of pedestrian circulation. Have a qualified installer check hinge loading, anchorage and suitable stops.',
  faq:[['How is this different from a scissor-style collapsible gate?','This design folds on hinged leaves. A scissor gate uses a linked lattice that expands sideways. If the opening needs a true scissor lattice, specify it separately before asking for a quote.'],['Can most leaves fold to one side?','The preview includes unequal stacks. We confirm the post, usable clear opening and stop position before fabrication.'],['Does an open-bar gate offer privacy?','Not by itself. Choose the folding privacy gate when the objective is to screen the road view.']]},
 {id:'bifold-iron-door',name:'Bi-Fold Iron Door',family:'Folding gates',type:'folding_door',infill:'grill',fold:'2:2',size:[12,7],
  presets:[[10,7],[12,7],[14,8]],orient:'vertical',gap:65,
  intro:'A balanced bi-fold steel door for garages, courtyards and wider home entrances. Compare two leaves per side with other folding layouts before deciding where the stack should sit.',
  choose:'A 2+2 layout reduces the size of each individual swinging leaf but adds hinge joints. The closed elevation shows the leaf divisions; check the parked stack, not just the closed appearance.',
  site:'Record the narrowest opening, both diagonals and the swing zone in front of the jambs. Leave room for the folded pair and the hold-open hardware. Confirm the finished floor before setting bottom clearance.',
  faq:[['What does 2+2 mean on a bi-fold door?','Two hinged leaves fold to the left and two to the right. The remaining clear opening depends on the folding stacks and post arrangement.'],['Will a bi-fold gate save driveway depth?','It can reduce the reach of a single wide swinging leaf. The pairs still move into a swing zone, so mark it on the ground before confirming the layout.'],['What site details are needed for pricing?','Send the clear opening, wall or post details, finished floor level and two photos showing the space where the leaves will park.']]},
 {id:'iron-entrance-door',name:'Single-Leaf Iron Swing Gate',family:'Swing and sliding gates',size:[4,6],swingGallery:swingGallery.slice(2),patterns:['single-floral','single-floral'],
  intro:'An MS swing gate for pedestrian entrances, with a floral CNC-cut panel, horizontal bars and diamond mesh. Preview a 4 × 6 ft single-leaf opening, choose a finish and see an estimated weight and amount.',
  choose:'A single leaf works well for a side gate or pedestrian entrance with enough room for its swing. The patterned sheet and mesh allow different levels of visibility within the same leaf.',
  site:'Check swing direction, jambs, threshold level, latch clearance and the condition of the support. Keep the swing clear of paths and plan all required civil works before installation.',
  faq:[['What is a typical single-leaf swing gate size?','4 × 6 ft, width × height, is the planning size on this page. Enter your clear opening for a tailored estimate.'],['What is included in the supply-only amount?','The estimate includes MS gate fabrication, the SS dual-hinge set and powder coating if selected. GST and applicable installation are separate. Civil works are arranged by the customer.'],['Can I see a double-leaf gate instead?','Yes. Compare the double-leaf swing gate page for an 8 × 6 ft overall opening, horizontal louvers and floral CNC or vertical bars and a geometric centre.']]},
 {id:'double-swing-iron-gate',name:'Double-Leaf Iron Swing Gate',family:'Swing and sliding gates',size:[8,6],swingGallery:swingGallery.slice(0,2),patterns:['double-floral','double-geometric'],
  intro:'Compare a floral CNC and horizontal-louver swing gate with an open vertical-bar design and geometric centre. Use 8 × 6 ft overall as a planning size, then adjust the opening and compare estimates.',
  choose:'Two hinged leaves share the opening width. Horizontal louver infill provides more screening than open vertical bars. Check that both leaves can clear the approach and park safely.',
  site:'Measure between the finished posts, confirm the floor slope and central closing clearance, and have a qualified installer verify the posts, hinge supports and stops. The customer arranges all concrete and civil work.',
  faq:[['Is 8 × 6 ft the size of each leaf?','No. It is the full opening, width × height. Individual leaf sizes depend on the centre and jamb clearances.'],['Can I choose different infill patterns?','Yes. Choose floral CNC with horizontal louvers, or open vertical bars with a geometric centre, and compare the drawing and estimate.'],['Where is installation available?','Installation is a separate charge in Hyderabad and the rest of Telangana. Outside Telangana these swing gates are supply only. The customer arranges concrete and civil work.']]},
 {id:'sliding-iron-gate',name:'Sliding Iron Gate',family:'Swing and sliding gates',type:'sliding_gate',infill:'louvers',size:[14,6],
  presets:[[12,6],[14,6],[16,7]],orient:'vertical',gap:32,
  intro:'A bottom-rolling steel driveway gate for an opening with usable side run-back. Change the size and infill below to see how the front elevation changes before requesting a measured quote.',
  choose:'A sliding leaf avoids a large swing arc over the driveway. It needs a clear side pocket, a straight rail path, accessible drainage and a compatible guide post all the way through its travel.',
  site:'Photograph the full run-back side, both posts, finished driveway levels and drainage. The installer must specify the concrete support, rails, guides, end stops and anti-lift or anti-derailment measures after checking the site.',
  faq:[['How much side run-back space do I need?','Leave space beyond the opening for the moving leaf, guide overlap and stops. The exact pocket is determined from the site layout and is not equal to every clear-opening width.'],['Which parts use stainless steel?','We use stainless steel hardware, such as wheels and the track rail, where the selected sliding design uses them. The main hollow-section frame is mild steel.'],['Can you plan for automation later?','Mention it before finalising the design. Powered operation needs a separate assessment for pinch and crush points, controls and emergency release. This page previews manual gate geometry, not an automation package.']]},
 {id:'sliding-swing-iron-gate',name:'Sliding + Swing Iron Gate',family:'Swing and sliding gates',type:'sliding_swing_gate',infill:'grill',size:[16,6],
  presets:[[12,6],[16,6],[18,7]],orient:'vertical',gap:42,
  intro:'A sliding vehicle leaf paired with a hinged pedestrian leaf in one coordinated steel elevation. Useful when everyday foot traffic needs a separate opening from the vehicle gate.',
  choose:'Split the facade by how it will be used: pedestrian access on the side people naturally approach, vehicle opening aligned to the drive and room for the sliding leaf to park. This preview is not a final leaf-width schedule.',
  site:'Send your preferred walking side, the vehicle path and the full side-pocket dimensions. Have the site team verify that the pedestrian swing, sliding travel and guides cannot interfere with one another.',
  faq:[['Is the pedestrian leaf cut into the sliding gate?','This design shows separate sliding and hinged leaves, not a wicket cut through a single moving panel. That distinction affects framing, clearances and safety.'],['Does the preview set the final split width?','No. The preview shows the layout concept. The actual split is agreed after measuring usable widths, guides, posts and circulation.'],['Can both leaves use the same finish?','Yes, the finish can be coordinated. Hardware, motion and clearance details vary by leaf.']]},
 {id:'folding-privacy-gate',name:'Folding Privacy Gate',family:'Privacy gates and screens',type:'folding_privacy',infill:'louvers',fold:'2:2',size:[12,7],
  presets:[[8,7],[10,7],[12,7]],orient:'vertical',gap:22,
  intro:'A folding steel-frame louver gate that screens a courtyard or entrance without requiring a long sliding pocket. Compare infill direction and panel divisions using the same design engine as CutList.',
  choose:'Look at the sightline from the road, not just the straight-on elevation. Tight spacing can reduce visibility but can also increase wind exposure and weight; the intended privacy level needs to be reviewed at the site.',
  site:'Record exposed wind, opening height, post condition and the direction the fold stacks will park. The installer should check each hinge support, the hold-open arrangement and any pinch points between leaves.',
  faq:[['Is a folding louver gate completely private?','Not necessarily. Views depend on gap, blade shape and viewing angle. A close elevation cannot tell you what will be visible from the side or after dark.'],['Can I pick vertical or horizontal infill?','The preview lets you compare them. Final member choice and gap are subject to frame loading, weather exposure and acceptable sightlines.'],['When is a sliding privacy design a better fit?','When side run-back is available and the entrance should stay clear of a swing or folding stack, compare the sliding gate.']]},
 {id:'vertical-privacy-screen',name:'Vertical Iron Privacy Screen',family:'Privacy gates and screens',type:'fixed_louvers',infill:'louvers',size:[6,7],
  presets:[[4,6],[6,7],[8,7]],orient:'vertical',gap:28,
  intro:'A fixed vertical slat screen for side passages, entry returns and boundary insets. Set the opening and target gap below to compare how much open space remains between the members.',
  choose:'Vertical lines suit narrow openings and pair well with a matching privacy gate. A fixed screen is not an opening gate, and visual screening is not the same as structural fall protection or noise control.',
  site:'Measure the points that will support the frame and show their material in photographs. Tall or exposed screens need a review of wind loading, frame supports and anchors before an order is confirmed.',
  faq:[['Will a vertical screen block all views?','No. The amount screened varies with the spacing, member depth, viewing angle and light behind the screen.'],['Is this a balcony safety railing?','No. It is a privacy-panel design. If the opening is near a drop, specify a separately engineered guarding solution.'],['Can a fixed screen match a folding gate?','Yes, a coordinated finish and line pattern can be planned while keeping the fixed-panel anchors and the gate hardware separate.']]},
 {id:'horizontal-privacy-screen',name:'Horizontal Iron Privacy Screen',family:'Privacy gates and screens',type:'fixed_louvers',infill:'louvers',size:[8,6],
  presets:[[4,6],[6,6],[8,6]],orient:'horizontal',gap:30,
  intro:'A fixed horizontal steel louver screen for wide courtyard returns, porch walls and service-area screening. Compare a wide rhythm of slats without treating the preview as a construction drawing.',
  choose:'Horizontal openings can suit wider bays where the lines should connect to a gate or wall band. Confirm the gap at standing eye level and retain any ventilation and maintenance access required by the equipment or room.',
  site:'Check whether the screen sits between posts or on its own support frame. Exposed, wide bays may need a different support arrangement from small sheltered panels; do not use the preview to choose anchor size or spacing.',
  faq:[['Can this screen cover AC outdoor units?','Only after checking required air clearances and service access with the equipment supplier. Do not obstruct exhaust or place a fixed panel over a maintenance opening.'],['Can a horizontal screen serve as a safety barrier?','No, not as shown. Where fall protection is required, ask for a separately designed guard and account for climbability.'],['Can I get a quote for several bay sizes?','Yes. Provide width and height for each bay, the support material and a photo showing where access panels or doors must remain clear.']]}
];
const styles='/css/iron-gates.css?v=20261216a';
const e=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pathOf=p=>url+(p?'/'+p.id:'');
const imgOf=p=>'/images/products/iron-gates/'+p.id+'.svg';
const disclaimer='Planning drawings only. Opening sizes shown are examples, not stock sizes or approved limits. Finish chips are indicative; confirm the physical sample, profiles, fixings and final rate before ordering.';
const material='We use APL Apollo or Tata mild-steel hollow sections for the iron framework. Stainless steel hinges, wheels and track rails are used where applicable to the chosen design; final hardware specification is stated in the quote.';
const colourOptions=[['black','Matt Black','#282a2d'],['anthracite','Anthracite Grey','#4b5057'],['champagne','Champagne','#9e8967'],['white','Traffic White','#edece7'],['none','None (uncoated)','#72777b']];
const groupNames=['Folding gates','Swing and sliding gates','Privacy gates and screens'];
function head(meta,body) {
 const schema=JSON.stringify(meta.graph).replace(/</g,'\\u003c');
 const photoMeta=meta.photo?'<meta property="og:image" content="'+origin+e(meta.photo)+'"><meta name="twitter:card" content="summary_large_image">':'<meta name="twitter:card" content="summary">';
 return '<!doctype html>\n<html lang="en-IN"><head>\n<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n<title>'+e(meta.title)+'</title><meta name="description" content="'+e(meta.desc)+'"><link rel="canonical" href="'+origin+meta.url+'">\n<meta name="robots" content="index,follow,max-image-preview:large"><meta property="og:type" content="website"><meta property="og:title" content="'+e(meta.title)+'"><meta property="og:description" content="'+e(meta.desc)+'"><meta property="og:url" content="'+origin+meta.url+'">'+photoMeta+'\n<link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/css/styles.css"><link rel="stylesheet" href="/css/site-nav.css?v=20261112cls"><link rel="stylesheet" href="/css/site-footer.css?v=20261211-glass-ui"><link rel="stylesheet" href="'+(meta.hinges?'/css/iron-gates.css?v=20261216-hinges':meta.mixed?'/css/iron-gates.css?v=20261216-mixed':meta.gallery?'/css/iron-gates.css?v=20261216-split2':styles)+'">\n<script type="application/ld+json">'+schema+'</script>\n<script defer src="/js/iron-works-ga4.js?v=20261217-iron-ga4"></script>\n<script defer src="/js/analytics.js?v=20261217-iron-ga4"></script>\n</head><body class="wm-iron">\n<main id="main-content">'+body+'</main>\n<script defer src="/js/nav-tree.js?v=20261216-iron-gates"></script><script defer src="/js/site-nav.js?v=20261216-iron-gates"></script><script defer src="/js/site-footer.js?v=20261211-copy-verified"></script>'+(meta.mixed?'<script defer src="/js/mixed-gate-estimator.js?v=20261217-iron-ga4"></script>':meta.gallery?'<script defer src="/js/swing-gate-estimator.js?v=20261217-iron-ga4"></script>':meta.design?'<script defer src="/js/iron-gate-configurator.js?v=20261217-iron-ga4"></script>':'')+(meta.hinges?'<script defer src="/js/iron-gate-hinge-options.js?v=20261216a"></script>':'')+'\n</body></html>\n';
}
function graph(p,name,desc,faq) {
 // These are custom quote pages, not fixed-price Product offers.
 const canonical=origin+pathOf(p), primary=p?.swingGallery?.[0]||(p?.photo?{src:p.photo,w:800,h:1312}:null), parts=[['Home','/'],['Iron Gates & Privacy Screens',url], ...(p?[[p.name,pathOf(p)]]:[])];
 const designs={'@type':'ItemList',numberOfItems:pages.length,itemListElement:pages.map((pg,i)=>({'@type':'ListItem',position:i+1,name:pg.name,url:origin+pathOf(pg)}))};
 return {'@context':'https://schema.org','@graph':[
   {'@type':p?'WebPage':'CollectionPage',url:canonical,name,description:desc,inLanguage:'en-IN',
    ...(p?{}:{mainEntity:designs}),...(primary?{primaryImageOfPage:{'@type':'ImageObject',url:origin+primary.src,width:primary.w,height:primary.h}}:{})},
   {'@type':'BreadcrumbList',itemListElement:parts.map(([label,href],i)=>({'@type':'ListItem',position:i+1,name:label,item:origin+href}))},
   ...(faq?.length?[{'@type':'FAQPage',mainEntity:faq.map(([q,a])=>({'@type':'Question',name:q,acceptedAnswer:{'@type':'Answer',text:a}}))}]:[])
 ]};
}
function crumbs(p) {
 return '<nav class="ig-crumb" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">›</span>'+
   (p?'<a href="'+url+'">Iron Gates &amp; Privacy Screens</a><span aria-hidden="true">›</span><span aria-current="page">'+e(p.name)+'</span>':'<span aria-current="page">Iron Gates &amp; Privacy Screens</span>')+'</nav>';
}
function panel(title,inner,id) {
 return '<section class="ig-section"'+(id?' id="'+id+'"':'')+'><div class="ig-wrap"><h2>'+e(title)+'</h2>'+inner+'</div></section>';
}
function cards(list) {
 return '<div class="ig-cards">'+list.map(p=>'<article class="ig-card"><a tabindex="-1" aria-hidden="true" href="'+pathOf(p)+'"><img loading="lazy" decoding="async" width="720" height="405" src="'+imgOf(p)+(p.swingGallery||p.id==='sliding-iron-gate'||p.id==='sliding-swing-iron-gate'?'?v=20261216-pattern2':'')+'" alt=""></a><h3><a href="'+pathOf(p)+'">'+e(p.name)+'</a></h3><p>'+e(p.intro)+'</p><a href="'+pathOf(p)+'#gate-configurator">See sizes &amp; preview <span aria-hidden="true">→</span></a></article>').join('')+'</div>';
}
function faqHTML(qa) {
 return qa.map(([q,a])=>'<details><summary>'+e(q)+'</summary><p>'+e(a)+'</p></details>').join('');
}
function config(p) {
 const [w,h]=p.size,k=dimensions(w,h,'ft'),area=w*h;
 const selects=p.fold?'<label>Panel split<select name="fold">'+[['1:2','1 + 2 leaves'],['2:2','2 + 2 leaves'],['3:1','3 + 1 leaves'],['3:3','3 + 3 leaves']].map(([v,l])=>'<option value="'+v+'"'+(v===p.fold?' selected':'')+'>'+l+'</option>').join('')+'</select></label>':'';
 const wa='https://wa.me/917895328080?text='+encodeURIComponent('WoodenMax quote request: '+p.name+'. My clear opening and project city: ');
 return '<p>Enter the clear opening (width first). The configurator checks proportions and draws the layout; fabrication and installation need a project quote.</p>'+
 '<div class="ig-grid" data-iron-configurator data-type="'+p.type+'" data-infill="'+p.infill+'" data-name="'+e(p.name)+'">'+
 '<figure class="ig-panel ig-drawing"><img data-ig-preview src="'+imgOf(p)+'" width="720" height="405" alt="'+e(p.name)+' concept drawing for '+w+' by '+h+' feet" decoding="async"><figcaption>Front elevation preview. It is not a workshop drawing or a safety approval.</figcaption></figure>'+
 '<div class="ig-panel"><h3>Opening, infill and finish</h3><form novalidate><div class="ig-forms">'+
 '<label>Opening width<input name="width" type="number" inputmode="decimal" value="'+w+'"></label><label>Opening height<input name="height" type="number" inputmode="decimal" value="'+h+'"></label>'+
 '<label>Measurement unit<select name="unit"><option value="ft">Feet</option><option value="mm">Millimetres</option></select></label>'+
 '<label>Infill direction<select name="orientation"><option value="vertical"'+(p.orient==='vertical'?' selected':'')+'>Vertical</option><option value="horizontal"'+(p.orient==='horizontal'?' selected':'')+'>Horizontal</option></select></label>'+
 '<label>Target clear gap (mm)<input name="gap" type="number" inputmode="numeric" min="4" max="120" step="1" value="'+p.gap+'"></label>'+selects+'</div>'+
 '<span class="ig-colour-label" data-ig-colour-label>Finish: Matt Black</span><div class="ig-colours" role="group" aria-label="Finish colours">'+colourOptions.map(([id,name,hex])=>'<button type="button" class="ig-swatch" data-ig-colour="'+id+'" aria-label="'+e(name)+'" title="'+e(name)+'" aria-pressed="'+(id==='black')+'"><i aria-hidden="true" style="--ig-paint:'+hex+'"></i></button>').join('')+'</div></form>'+
 '<h3 class="ig-colour-label">Common planning sizes</h3><div class="ig-presets">'+p.presets.map(([a,b])=>'<button type="button" data-ig-preset="'+a+':'+b+'" aria-pressed="'+(a===w&&b===h)+'">'+a+' × '+b+' ft</button>').join('')+'</div>'+
 '<dl class="ig-facts" data-ig-facts><dt>Opening</dt><dd>'+k.widthMm+' × '+k.heightMm+' mm</dd><dt>Opening area</dt><dd>'+area+' sq ft</dd><dt>Finish</dt><dd>Matt Black</dd></dl>'+
 '<p class="ig-status" data-ig-status aria-live="polite">Concept elevation shown. Enable JavaScript to adjust the drawing.</p><div class="ig-notice" data-ig-fit hidden role="status"></div>'+
 '<div class="ig-actions"><a class="ig-action ig-primary" data-ig-enquiry href="'+e(wa)+'">Request quote on WhatsApp</a><a class="ig-action" href="/contact">Enquiry form</a></div>'+
 '<p class="ig-small">Price on project quote. No online payment for this configuration.</p></div></div>';
}
function swingConfig(p) {
 const [w,h]=p.size;
 const options=p.patterns.filter((id,i)=>p.patterns.indexOf(id)===i).map(id=>'<option value="'+id+'">'+e(p.swingGallery[p.patterns.indexOf(id)].title)+'</option>').join('');
 return '<div class="ig-grid" data-swing-estimate><figure class="ig-panel ig-drawing"><img data-swing-drawing src="'+imgOf(p)+'" alt="'+e(p.name)+' design elevation" width="720" height="450"><figcaption>Adjustable elevation based on the design references below. Use the references for the original artwork; fabrication and fit are confirmed separately.</figcaption></figure>'+
 '<div class="ig-panel"><h3>Opening, design and finish</h3><form novalidate><div class="ig-forms">'+
 '<label>Clear opening width<input name="width" type="number" value="'+w+'" step="any" inputmode="decimal"></label><label>Clear opening height<input name="height" type="number" value="'+h+'" step="any" inputmode="decimal"></label>'+
 '<label>Units<select name="unit"><option value="ft">Feet</option><option value="mm">Millimetres</option></select></label><label>Gate design<select name="pattern">'+options+'</select></label>'+
 '<label>Finish<select name="finish"><option value="black">Matt Black powder coat</option><option value="grey">Grey powder coat</option><option value="white">White powder coat</option><option value="champagne">Champagne powder coat</option><option value="none">Uncoated</option></select></label>'+
 '<label>Installation area<select name="region"><option value="none">Supply only</option><option value="hyderabad">Hyderabad</option><option value="telangana">Rest of Telangana</option><option value="outside">Outside Telangana (supply only)</option></select></label></div></form>'+
 '<dl class="ig-facts ig-swing-cost" data-swing-output aria-label="Estimated weight and amounts"></dl><p class="ig-status" data-swing-status role="status">Adjust the opening to estimate weight and amounts.</p>'+
 '<p class="ig-small"><strong>GST extra.</strong> Installation is separately priced and offered only in Hyderabad and the rest of Telangana. Customer arranges all concrete and civil work.</p><div class="ig-actions"><a class="ig-action ig-primary" data-swing-quote href="/contact">Request a measured quote</a></div></div></div>';
}
function legacySlidingConfig() {
 const source=fs.readFileSync(path.join(root,'products/iron-gates/cnc-mixed-louver-iron-gate.html'),'utf8');
 const marker='<div class="ig-grid" data-mixed-gate>';
 const form=source.split(marker)[1].split('</section>')[0];
 return '<p>Choose a reference pattern and enter your clear opening. For more infill options, see <a href="/products/iron-gates/cnc-mixed-louver-iron-gate">CNC mixed-louver iron gates</a>.</p>'+
 marker.replace('data-mixed-gate>','data-mixed-gate data-mixed-weight="legacy-sliding-reference">')+
 form.replace('cnc-mixed-louver-iron-gate.svg','sliding-iron-gate.svg?v=20261216-pattern2')
     .replace('CNC Mixed-Louver Iron Gate adjustable elevation','Sliding Iron Gate adjustable elevation')
     .replace('value="12"','value="14"')
     .replace('<option value="swing">Double swing</option><option value="combo">Sliding + swing</option>','')
     .replace('Refer to the photos for the original pattern; this is not a fabrication drawing.','See the CNC mixed-louver page for full-size design references. This is not a fabrication drawing.');
}
function product(p) {
 const title=p.swingGallery?p.name+' in Hyderabad | Design & Estimate | WoodenMax':p.name+' in Hyderabad | Size & Finish Preview | WoodenMax';
 const desc=p.swingGallery?p.intro:p.intro.split(/(?<=[.!?])\s/)[0]+' Preview your size and finish online.';
 const hero='<header class="ig-hero"><div class="ig-wrap">'+crumbs(p)+'<p class="ig-kicker">'+e(p.family)+' · Hyderabad</p><h1>'+e(p.name)+'</h1><p class="ig-lead">'+e(p.intro)+'</p><ul class="ig-pills"><li>Made to measure</li><li>MS hollow frame</li><li>Site-specific quote</li></ul><div class="ig-actions"><a class="ig-action ig-primary" href="#gate-configurator">Configure your opening</a><a class="ig-action" href="'+url+'">Compare designs</a></div></div></header>';
 const photoHTML=p.photo?panel('Entry grill reference','<figure class="ig-panel ig-photo"><img loading="lazy" decoding="async" width="800" height="1312" src="'+p.photo+'" alt="White vertical-bar entrance grill door with a matching fixed side panel"><figcaption>Reference photo: an open-bar pedestrian door with a fixed side panel. The photographed layout is not the configuration priced or previewed on this page.</figcaption></figure>'):'';
 const swingHTML=p.swingGallery?panel(p.name+' photos',
   '<p>Original design references. Image annotations are not workshop specifications.</p>'+
   '<div class="ig-swing-gallery">'+p.swingGallery.map((g,i)=>'<figure class="ig-panel"><a href="'+e(g.src)+'" aria-label="'+e('Enlarge: '+g.title)+'"><img src="'+e(g.src)+'" width="'+g.w+'" height="'+g.h+'" loading="lazy" decoding="async" alt="'+e(g.alt)+'"></a><figcaption><h3>'+e(g.title)+'</h3><p>'+e(g.alt)+'</p><button type="button" class="ig-action" data-swing-pattern="'+p.patterns[i]+'">Preview this pattern</button></figcaption></figure>').join('')+'</div>','swing-gate-designs'):'';
 const related=pages.filter(x=>x!==p&&x.family===p.family).slice(0,3);
 return head({title,desc,url:pathOf(p),photo:p.swingGallery?.[0].src||p.photo,gallery:!!p.swingGallery,mixed:p.id==='sliding-iron-gate',hinges:!!p.swingGallery||p.id==='sliding-swing-iron-gate'||p.id==='sliding-iron-gate',graph:graph(p,p.name,desc,p.faq),design:true},hero+
   panel(p.swingGallery?'Preview, weight and budget estimate':'Design preview and size calculator',p.swingGallery?swingConfig(p):p.id==='sliding-iron-gate'?legacySlidingConfig():config(p),'gate-configurator')+swingHTML+
   panel('Where this design makes sense','<p>'+e(p.choose)+'</p>'+photoHTML.replace(/^$/,'')+'<h3>Materials and finish</h3><p>'+e(material)+'</p><p>Choose powder coating or supply uncoated where suitable. For exterior mild steel, agree the corrosion-protection plan before choosing an uncoated finish.</p>')+
   panel('Site measurements and safe installation','<p>'+e(p.site)+'</p><ul class="ig-checklist"><li>Send the clear width, height, city and photos of the opening and nearby obstructions.</li><li>Do not fabricate or install from the preview alone. Ask a qualified installer to verify the supporting structure and safe clearances.</li><li>Confirm supply or installation scope, finish, transport and site works in the written quote.</li></ul><p class="ig-small">'+e(disclaimer)+'</p>')+
   panel('Frequently asked questions',faqHTML(p.faq),'faq')+
   panel('Compare related designs',cards(related)+'<p class="ig-small"><a href="'+url+'">All Iron Gates &amp; Privacy Screens</a> · <a href="/products/grills">Window safety grills</a> · <a href="/products/metal-louvers">Aluminium façade louvers</a></p>'));
}
const hubName='Iron Gates & Privacy Screens';
const hubFaq=[
 ['Which opening style fits my driveway?','Use sliding when there is a clear side pocket. A swing or fold design needs enough room for the leaves to move or park. For everyday foot traffic, look at the combined sliding and swing layout.'],
 ['Can I see my size and colour online?','Yes. Open a design page, enter the clear width and height and select a finish. The drawing helps compare layouts, but the site and fabrication details are confirmed separately.'],
 ['Is pricing shown online?','The single- and double-leaf swing pages show indicative supply and installation amounts. Other layouts are quoted after confirming dimensions, materials and scope.'],
 ['Do you install outside Hyderabad?','Ask us to confirm service coverage for your city. Hyderabad and Telangana are the primary fabrication and installation area; outstation supply and installation scope must be agreed before ordering.']
];
function hub() {
 const desc='Compare made-to-measure iron gates and MS privacy screens in Hyderabad. Explore sliding, swing, folding and fixed designs with live size and finish previews.';
 const hero='<header class="ig-hero"><div class="ig-wrap">'+crumbs()+'<p class="ig-kicker">Custom metalwork · Hyderabad</p><h1>Iron Gates &amp; Privacy Screens</h1><p class="ig-lead">Choose the movement first, then the infill. Compare folding, sliding and swing gates for your entrance, or choose a fixed screen to soften the view across a terrace or courtyard.</p><ul class="ig-pills"><li>APL Apollo / Tata MS hollow sections</li><li>SS hardware where used</li><li>Live size &amp; finish previews</li></ul><div class="ig-actions"><a class="ig-action ig-primary" href="#compare-iron-designs">Compare designs</a><a class="ig-action" href="/contact">Request a quote</a></div></div></header>';
 return head({title:'Iron Gates & Privacy Screens in Hyderabad | WoodenMax',desc,url,graph:graph(null,hubName,desc,hubFaq)},hero+
 panel('Compare iron gate and privacy screen designs','<div class="ig-hub-groups">'+groupNames.map(g=>'<div><h3>'+g+'</h3>'+cards(pages.filter(p=>p.family===g))+'</div>').join('')+'</div>','compare-iron-designs')+
 panel('Plan your opening before pricing','<p><a href="'+url+'/iron-entrance-door#swing-gate-designs">Single-leaf CNC swing gate</a> or <a href="'+url+'/double-swing-iron-gate#swing-gate-designs">double-leaf swing gates with CNC, louvers and geometric bars</a>.</p><p class="ig-actions"><a class="ig-action" href="/products/iron-gates/cnc-mixed-louver-iron-gate">CNC Mixed-Louver Iron Gate</a><a class="ig-action" href="/products/iron-gates/cnc-louver-privacy-gate">CNC Louver Privacy Gate</a></p><p>'+e(material)+'</p><p>If the opening is mainly for vehicles, photograph the side run-back and driveway slope. For pedestrians, show the walking route and threshold. For privacy panels, show the sightline you want to block and any required ventilation.</p><p>Share your rough dimensions and design choice first. Once the budget and scope are agreed, we check site measurements and finish samples before manufacture. Where safety or structural support is involved, ask for a qualified site assessment.</p>')+
 panel('Frequently asked questions',faqHTML(hubFaq),'faq')+
 panel('Related product ranges','<div class="ig-actions"><a class="ig-action" href="/products/grills">Window security grills</a><a class="ig-action" href="/products/metal-louvers">Façade louvers</a><a class="ig-action" href="/products/glass-railing">Glass railings</a></div>'));
}
function write(file,content) { fs.writeFileSync(path.join(root,file),content); }
if(require.main===module) {
 write('products/iron-gates.html',hub());
 for(const p of pages) {
  write(pathOf(p).slice(1)+'.html',product(p));
  const [foldingLeft,foldingRight]=(p.fold||'2:2').split(':').map(Number);
  const d=dimensions(...p.size,'ft');
  write(imgOf(p).slice(1),(p.swingGallery?swingDrawing(d.widthMm,d.heightMm,p.patterns[0],'black'):p.id==='sliding-iron-gate'||p.id==='sliding-swing-iron-gate'?mixedDrawing({...d,movement:p.id==='sliding-iron-gate'?'sliding':'combo',slidingWidthMm:Math.round(d.widthMm*.70)},'vertical-bands','black'):schematic({...d,type:p.type,colour:'black',orientation:p.orient,gapMm:p.gap,foldingLeft,foldingRight}))+'\n');
 }
}
module.exports={pages,hubName,pathOf,origin};
