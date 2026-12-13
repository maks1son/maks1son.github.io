// The drag gutter is useful only for translating a previously rendered plan.
// Never throw away a high-DPI frame on a fast device. On a slow one, three
// late animation frames in a row buy a smaller buffer for live projection
// (not for pan/settle, PNG or Word). Work in CSS units throughout.
export function createRasterBudget(canvas) {
  let prevWidth=0, prevHeight=0, prevDpi=0, last=0, late=0, limited=false;
  return function prepare(now,width,height,dpi,bleed,pad) {
    if (width!==prevWidth || height!==prevHeight || dpi!==prevDpi) {
      prevWidth=width; prevHeight=height; prevDpi=dpi;
      last=late=0; limited=false;
    }
    const active=pad===0 && bleed>0;
    const cap=Math.max(1,Math.floor(4*Math.sqrt(1350000/(width*height)))/4);
    if (active && dpi>cap && !limited) {
      const dt=now-last;
      if (last && dt>23 && dt<250) late++;
      else late=0;
      if (late>=3) limited=true;
      last=now;
    } else last=late=0;
    // Keep this decision stable until resize / DPR change. In particular do
    // not alternate large and small buffers if the cheaper frame hits 60 Hz.
    const compact=active && limited && dpi>cap;
    const ratio=compact ? cap : dpi, gutter=compact ? 0 : bleed;
    const w=Math.ceil((width+2*gutter)*ratio), h=Math.ceil((height+2*gutter)*ratio);
    if (canvas.width!==w || canvas.height!==h) {
      if (canvas.width!==w) canvas.width=w;
      if (canvas.height!==h) canvas.height=h;
      canvas.style.setProperty('--pm-bleed',gutter+'px');
    }
    return {ratio,edge:(gutter-pad)*ratio};
  };
}
