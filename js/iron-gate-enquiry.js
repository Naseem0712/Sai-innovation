/* Carry public gate configuration only; customer details stay on the contact form. */
(function (win) {
'use strict';
const products={
 'bifold-iron-door':'Bi-Fold Iron Door','cnc-louver-privacy-gate':'CNC Louver Privacy Gate',
 'cnc-mixed-louver-iron-gate':'CNC Mixed-Louver Iron Gate','double-swing-iron-gate':'Double Swing Iron Gate',
 'folding-privacy-gate':'Folding Privacy Gate','iron-entrance-door':'Iron Entrance Door',
 'sliding-iron-gate':'Sliding Iron Gate','sliding-swing-iron-gate':'Sliding + Swing Iron Gate',
 'collapsible-iron-gate':'Collapsible Iron Gate','horizontal-privacy-screen':'Horizontal Iron Privacy Screen',
 'vertical-privacy-screen':'Vertical Iron Privacy Screen'
};
const choices={
 design:{uniform:'Uniform louvers',mixed:'Mixed louvers','vertical-bands':'Floral / vertical bands','horizontal-scroll':'Horizontal scroll','privacy-board':'Privacy board','geometric-panels':'Geometric panels','open-vertical-louvers':'Open vertical louvers','single-floral':'Single floral','single-floral-detail':'Single floral detail','double-floral':'Double floral','double-geometric':'Double geometric'},
 finish:{black:'Matt Black',anthracite:'Anthracite Grey',grey:'Grey',white:'White',champagne:'Champagne Gold',none:'Uncoated',uncoated:'Uncoated'},
 layout:{swing:'Swing',sliding:'Sliding',combo:'Sliding + Swing',folding:'Folding','folding-sliding':'Overhead folding-sliding',fixed_louvers:'Fixed screen',folding_door:'Folding door',folding_privacy:'Folding privacy',sliding_gate:'Sliding',sliding_swing_gate:'Sliding + Swing',swing_gate:'Swing'},
 orientation:{vertical:'Vertical',horizontal:'Horizontal'}
};
const has=(o,k)=>typeof k==='string'&&Object.hasOwn(o,k);
function integer(value,lo,hi){
 if(typeof value!=='number'&&(typeof value!=='string'||!/^\d{1,5}$/.test(value)))return;
 const n=Number(value);
 if(Number.isInteger(n)&&n>=lo&&n<=hi)return String(n);
}
function bounded(config){
 const out={};
 const w=integer(config.w,900,20000),h=integer(config.h,900,3200);
 if(!w||!h)return out;
 out.w=w;out.h=h;
 for(const k of Object.keys(choices))if(has(choices[k],config[k]))out[k]=config[k];
 const gap=integer(config.gap,4,120), sliding=integer(config.sliding,900,19999);
 if(gap)out.gap=gap;
 if(out.layout==='combo'&&sliding&&Number(sliding)+750<=Number(w))out.sliding=sliding;
 if(typeof config.fold==='string'&&/^[1-4]:[1-4]$/.test(config.fold)&&config.fold.split(':').reduce((n,x)=>n+Number(x),0)<=6)out.fold=config.fold;
 return out;
}
function describe(q){
 const slug=q.get('gate');
 if(q.get('product')!=='iron-gates'||!has(products,slug))return '';
 const c=bounded(Object.fromEntries(q.entries()));
 const lines=['Product: '+products[slug]];
 if(c.w)lines.push('Clear opening: '+c.w+' × '+c.h+' mm (width × height)');
 for(const [key,label] of [['design','Design'],['layout','Layout'],['finish','Finish'],['orientation','Infill direction']])if(c[key])lines.push(label+': '+choices[key][c[key]]);
 if(c.gap)lines.push('Target clear gap: '+c.gap+' mm');
 if(c.sliding)lines.push('Sliding leaf: '+c.sliding+' mm');
 if(c.fold)lines.push('Folding split: '+c.fold.replace(':',' + ')+' leaves');
 return lines.join('\n');
}
function mount(anchor){
 const doc=anchor?.ownerDocument;
 const slug=/^\/products\/iron-gates\/([a-z-]+)(?:\.html)?\/?$/.exec(win.location.pathname)?.[1];
 if(!doc||!has(products,slug))return;
 let a=[...anchor.parentElement.querySelectorAll('a[href="/contact"]')].find(link=>link!==anchor);
 if(!a){a=doc.createElement('a');a.className='ig-action';a.textContent='Enquiry form';anchor.after(a);}
 a.target='_top';
 function update(config){
  const q=new URLSearchParams({product:'iron-gates',gate:slug,...bounded(config||{})});
  a.href='/contact?'+q.toString();
 }
 update();
 return update;
}
if(typeof module!=='undefined')module.exports={bounded,describe,mount};
win.WoodenMaxIronEnquiry={mount};
const doc=win.document;
if(!doc||!/^\/contact(?:\.html)?\/?$/.test(win.location.pathname))return;
const q=new URLSearchParams(win.location.search);
if(q.get('product')!=='iron-gates')return;
const select=doc.getElementById('product'), details=doc.getElementById('message');
if(select&&!select.value)select.value='Iron Gates & Privacy Screens';
const text=describe(q);
if(text&&details&&!details.value&&!details.dataset.gateDetailsEdited&&!details.matches(':focus'))details.value=text;
})(typeof window==='undefined'?globalThis:window);
