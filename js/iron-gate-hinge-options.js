/* Optional gate hardware preferences; never changes the price estimate. */
((env)=>{
'use strict';
const choices={
 barrel:['Round weld-on barrel hinge','A round barrel with a separate pin. The fabricator checks the hinge size, material and compatibility with the gate frame.'],
 lorry:['Lorry-style plate hinge','A hinged plate like the SS304-marked reference. Grade and load rating are confirmed for the selected hardware.'],
 block:['Block-and-pin pivot hinge','Two mounting blocks and a pivot pin. “Block-and-pin” describes the reference shape; confirm the actual hardware specification in the quote.'],
 holdfast:['Wall-to-door embedded holdfast','An embedded steel holdfast supports the wall-side hinge connection. Subject to a site check of the wall, support and anchorage; mortar alone is not an approved fixing.'],
 rocker:['Rocker-style tandem wheel set','A pivoting carrier under the sliding leaf. The bottom wheel sets support the moving leaf on the rail; confirm the groove, rail and rated capacity together.'],
 bracket:['Bracket-mounted tandem wheel set','Two rollers in a rigid carrier beneath the gate. Match the wheel groove to the selected rail and have the installer verify the capacity and alignment.'],
 post:['Steel post or frame','Connect the hinge to a suitable steel post or frame. Confirm the support, hinge rating and final fixing on site.']
};
const frame='<svg viewBox="0 0 152 104" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><defs><linearGradient id="metal"><stop stop-color="#7d8b93"/><stop offset=".45" stop-color="#e3e8e9"/><stop offset="1" stop-color="#87949a"/></linearGradient><pattern id="wall" width="19" height="13" patternUnits="userSpaceOnUse"><path d="M0 0h19v13M9.5 0v6.5M0 6.5h19" stroke="#a89a88" fill="none" stroke-width=".65"/></pattern></defs><rect width="152" height="104" rx="9" fill="#f2efe7"/>';
const wheelBase='<path d="M14 88H138v7H14z" fill="#829199" stroke="#4c5559"/><path d="M22 85h108" stroke="#65767d" stroke-width="4"/><rect x="27" y="11" width="98" height="16" fill="#b4bbb7" stroke="#4c5559"/><circle cx="49" cy="66" r="19" fill="url(#metal)" stroke="#4c5559" stroke-width="1.5"/><circle cx="103" cy="66" r="19" fill="url(#metal)" stroke="#4c5559" stroke-width="1.5"/>';
const pieces={
 rocker:wheelBase+'<g stroke="#4c5559" stroke-width="1.5" fill="url(#metal)"><rect x="34" y="27" width="84" height="8" rx="2"/><path d="M37 63l39-26 39 26-13 10-26-13-26 13z"/><circle cx="76" cy="44" r="4"/><circle cx="49" cy="66" r="4"/><circle cx="103" cy="66" r="4"/></g>',
 bracket:wheelBase+'<g stroke="#4c5559" stroke-width="1.5" fill="url(#metal)"><path d="M29 27h94v47H29z"/><circle cx="49" cy="66" r="6"/><circle cx="103" cy="66" r="6"/><path d="M51 37h50" fill="none"/></g>',
 barrel:'<g fill="url(#metal)" stroke="#4c5559" stroke-width="1.4"><rect x="65" y="11" width="21" height="37" rx="4"/><rect x="65" y="52" width="21" height="41" rx="4"/><rect x="71" y="20" width="9" height="66" rx="2"/><path d="M66 47h19m-19 5h19" fill="none"/><path d="M62 17H45v29h17m26 9h17v32H88" fill="none"/></g>',
 lorry:'<g fill="url(#metal)" stroke="#4c5559" stroke-width="1.4"><path d="M56 23H29v55h27l17-11V35zM89 23h34v55H89L72 67V35z"/><rect x="66" y="13" width="14" height="78" rx="5"/><path d="M67 33h12m-12 38h12"/><circle cx="42" cy="40" r="3"/><circle cx="42" cy="62" r="3"/><circle cx="110" cy="40" r="3"/><circle cx="110" cy="62" r="3"/></g>',
 block:'<g fill="url(#metal)" stroke="#4c5559" stroke-width="1.5"><rect x="69" y="17" width="13" height="71" rx="2"/><rect x="57" y="10" width="37" height="27" rx="2"/><rect x="57" y="67" width="37" height="27" rx="2"/><circle cx="84" cy="83" r="2.5"/><path d="M57 22H43m51 60h14" fill="none"/></g>',
 post:'<g stroke="#4c5559" stroke-width="1.5"><rect x="26" y="17" width="35" height="69" fill="#acb8bd"/><rect x="91" y="27" width="44" height="48" fill="#c0c5c0"/><path d="M61 46h30v11H61" fill="#65777f"/><rect x="73" y="37" width="10" height="29" rx="3" fill="url(#metal)"/></g>',
 holdfast:'<g stroke="#4c5559" stroke-width="1.4"><rect x="7" y="12" width="71" height="80" fill="#e8daca"/><rect x="7" y="12" width="71" height="80" fill="url(#wall)"/><path d="M21 41l13 8h51v8H34l-13 7 3-11z" fill="#66767e"/><rect x="81" y="35" width="11" height="33" rx="3" fill="url(#metal)"/><path d="M92 44h11v14H92" fill="#78898d"/><rect x="103" y="21" width="38" height="63" fill="#b4bbb7"/></g>'
};
function sketch(key){const id=Object.hasOwn(pieces,key)?key:'barrel';return (frame+pieces[id]+'</svg>').replaceAll('id="metal"','id="gate-metal-'+id+'"').replaceAll('id="wall"','id="gate-wall-'+id+'"').replaceAll('#metal','#gate-metal-'+id).replaceAll('#wall','#gate-wall-'+id);}
function quoteText(text,hinge,fix,wheel){
 const base=text.split(' | Hardware preferences: ')[0], options=[];
 if(hinge&&fix)options.push('Hinge: '+choices[hinge][0],'Fixing: '+choices[fix][0]);
 if(wheel)options.push('Sliding wheels: '+choices[wheel][0]);
 return options.length?base+' | Hardware preferences: '+options.join('; ')+' (subject to site confirmation).':base;
}
if(typeof module!=='undefined')module.exports={choices,sketch,quoteText};
const doc=env.document;
const R=doc?.querySelector('[data-swing-estimate], [data-mixed-gate], [data-custom-louver], [data-iron-configurator][data-type="sliding_swing_gate"]');
if(!R)return;
const form=R.querySelector('form'), movement=form.elements.namedItem('movement');
const link=R.querySelector('[data-swing-quote], [data-mixed-quote], [data-ig-enquiry]');
if(!link)return;
let hingeChanged=false,wheelChanged=false;
const hinges=doc.createElement('details');hinges.className='ig-hinge-options';
hinges.innerHTML='<summary>Hinges &amp; wall fixing</summary><div class="ig-forms">'+
 '<label>Hinge type<select data-hinge-choice><option value="barrel">Round weld-on barrel hinge</option><option value="lorry">Lorry-style plate hinge</option><option value="block">Block-and-pin pivot hinge</option></select></label>'+
 '<label>Fixing type<select data-fixing-choice><option value="post">Steel post or frame</option><option value="holdfast">Wall-to-door embedded holdfast</option></select></label></div>'+
 '<div class="ig-hinge-sketches"><figure data-hinge-card></figure><figure data-fixing-card></figure></div>'+
 '<p class="ig-small">Your choices go with the quote request. Any shown estimate still uses the standard hinge allowance; confirm hardware, fixings and charges after checking the gate and support.</p>';
const wheels=doc.createElement('details');wheels.className='ig-hinge-options';
wheels.innerHTML='<summary>Sliding wheels &amp; rail</summary><div class="ig-forms">'+
 '<label>Bottom wheel type<select data-wheel-choice><option value="rocker">Rocker-style tandem wheel set</option><option value="bracket">Bracket-mounted tandem wheel set</option></select></label></div>'+
 '<div class="ig-hinge-sketches"><figure data-wheel-card></figure></div>'+
 '<p class="ig-small">The bottom wheel sets support the sliding leaf; required quantity depends on the estimated moving leaf weight. The upper guide does not carry its weight. Your choice goes with the quote request, without changing the standard wheel allowance.</p>';
form.after(hinges,wheels);
const H=hinges.querySelector('[data-hinge-choice]'), F=hinges.querySelector('[data-fixing-choice]'), W=wheels.querySelector('[data-wheel-choice]');
function updateQuote(){
 const raw=link.getAttribute('href');if(!raw||!raw.startsWith('https://wa.me/'))return;
 const url=new URL(raw),text=url.searchParams.get('text')||'';
 const h=hingeChanged&&!hinges.hidden, w=wheelChanged&&!wheels.hidden;
 const value=quoteText(text,h?H.value:null,h?F.value:null,w?W.value:null);
 if(value!==text){url.searchParams.set('text',value);link.href=url.toString();}
}
function draw(panel,where,key){
 const target=panel.querySelector(where);target.innerHTML=sketch(key)+'<figcaption><strong>'+choices[key][0]+'</strong><span>'+choices[key][1]+'</span></figcaption>';
}
function visibility(){
 const m=movement?.value||(R.dataset.type==='sliding_swing_gate'?'combo':'swing');
 hinges.hidden=m==='sliding';wheels.hidden=m!=='sliding'&&m!=='combo';
 if(hinges.hidden)hinges.open=false;
 if(wheels.hidden)wheels.open=false;
 updateQuote();
}
hinges.addEventListener('input',()=>{
 hingeChanged=true;
 draw(hinges,'[data-hinge-card]',H.value);draw(hinges,'[data-fixing-card]',F.value);updateQuote();
});
wheels.addEventListener('input',()=>{
 wheelChanged=true;draw(wheels,'[data-wheel-card]',W.value);updateQuote();
});
movement?.addEventListener('input',visibility);
new MutationObserver(updateQuote).observe(link,{attributes:true,attributeFilter:['href']});
draw(hinges,'[data-hinge-card]',H.value);draw(hinges,'[data-fixing-card]',F.value);
draw(wheels,'[data-wheel-card]',W.value);visibility();
})(typeof window==='undefined'?globalThis:window);
