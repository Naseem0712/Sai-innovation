// Lightweight layout only. Production dimensions, details and price remain
// the responsibility of the server; saved unpriced layouts must be labelled as indicative.
(() => {
  window.woodenMaxQuickWindowLayout = ({width,height,glassCount,meshCount,opening,stackSide,shade}) => {
    if (![width,height].every(v=>Number.isFinite(v) && v>0)) return '';
    if (!opening && ![2,3,4].includes(glassCount)) return '';
    const scale = Math.min(280/width,185/height);
    const w=+(width*scale).toFixed(2), h=+(height*scale).toFixed(2);
    if (w<.2 || h<.2) return '';
    const inset=Math.min(4,w/15,h/15), interiorW=w-2*inset, interiorH=h-2*inset;
    const rect=(x,y,ww,hh,fill='none')=>`<rect x="${x}" y="${y}" width="${ww}" height="${hh}" fill="${fill}"/>`;
    const path=d=>`<path d="${d}"/>`;
    const colour=/^#[\da-f]{6}$/i.test(shade?.hex || '')?shade.hex:'none';
    const frameInk=colour==='none'?'#364644':window.woodenMaxFinishPicker.edge(colour);
    const outer=rect(0,0,w,h,colour);
    let details='';
    if (opening) {
      details=rect(inset,inset,interiorW,interiorH,'#eaf1f2');
      const x1=inset*2,y1=inset*2,x2=w-inset*2,y2=h-inset*2;
      if (opening==='top_hung') details+=path(`M${x1} ${y1} L${w/2} ${y2} L${x2} ${y1}`);
      else if (opening==='side_hung_left') details+=path(`M${x1} ${y1} L${x2} ${h/2} L${x1} ${y2}`);
      else if (opening==='side_hung_right') details+=path(`M${x2} ${y1} L${x1} ${h/2} L${x2} ${y2}`);
    } else {
      const part=interiorW/glassCount;
      const lap=Math.min(inset*.55,part*.12);
      for(let i=0;i<glassCount;i++){
        const x=inset+i*part-(i ? lap : 0);
        details+=rect(x,inset,part+(i ? lap : 0),interiorH,i%2?'#e1ebed':'#f2f6f6');
        const inner=Math.min(inset*.65,part*.1);
        details+=rect(x+inner,inset+inner,part+(i?lap:0)-2*inner,interiorH-2*inner);
      }
      if ([1,2].includes(meshCount)) {
        details+=rect(inset+lap,inset+lap,part*meshCount-2*lap,interiorH-2*lap,'url(#screen)');
      }
      if (glassCount===4 && part>15 && h>15) {
        const right=stackSide!=='left', y=h*.54;
        for(let i=0;i<4;i++){
          const c=inset+part*(i+.5), a=c+part*(right ? .16 : -.16), z=c-part*(right?.16:-.16), back=right?-3:3;
          details+=path(`M${z} ${y} H${a} M${a+back} ${y-2} L${a} ${y} L${a+back} ${y+2}`);
        }
      }
    }
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-3 -3 ${w+6} ${h+6}" width="${w+6}" height="${h+6}" data-preview="quick-layout"><defs><pattern id="screen" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6V0H6" fill="none" stroke="#637a76" stroke-width=".5"/></pattern></defs><g fill="none" stroke="${frameInk}" stroke-width="1" stroke-linejoin="round">${outer}${details}</g></svg>`;
    return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);
  };
})();
