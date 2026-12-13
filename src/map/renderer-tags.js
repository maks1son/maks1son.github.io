// A price tag is screen-aligned, independent of the projected scene. During
// interaction cache its immutable paint only, never its position, selection,
// connector, hit box or occlusion. All placement still runs for every frame.
// A short strip bounds the cost of a new sprite on copy-on-write canvases.
export function createTagAtlas() {
  const tiles = new Map(), pages = [], visible = [];
  let activeTheme = null, scale = 0, page = null, x = 0, full = false;
  function reset() {
    for (const sheet of pages) {
      sheet.removeEventListener('contextlost',reset);
      sheet.removeEventListener('contextrestored',reset);
      sheet.width = sheet.height = 1;
    }
    pages.length = visible.length = 0;
    tiles.clear();
    activeTheme = page = null;
    scale = x = 0;
    full = false;
  }
  function paint(ctx, labels, height, theme, moving, render) {
    const matrix = moving && labels.length >= 5 && ctx.getTransform?.();
    const dpi = matrix?.a;
    if (full || dpi !== scale || activeTheme !== theme) reset();
    const use = Number.isFinite(dpi) && dpi >= .75 && dpi <= 2 &&
      matrix.d===dpi && !matrix.b && !matrix.c && !ctx.isContextLost?.();
    visible.length = 0;
    if (use) {
      scale = dpi; activeTheme = theme;
      const h = Math.ceil(height*dpi) + 8;
      // Populate first; reading while repeatedly extending a canvas can cause
      // an implementation to take a full bitmap snapshot on every label.
      for (let i=0;i<labels.length;i++) {
        const tag = labels[i];
        const {group, bubble, count, text, number, w} = tag;
        if (group.selected || group.isSubject) continue;
        const key = bubble ? 'b'+count+':'+group.excluded :
          [group.entry.point.kind,number,text,w,group.excluded,group.entry.point.current,group.entry.point.selected].join('|');
        let tile = tiles.get(key);
        if (!tile) {
          const width = Math.ceil(w*dpi)+8;
          if (width > 1024) continue;
          if (!page || x+width > 1024) {
            // At most 4 MiB of RGBA. Fall through to normal vector paint
            // when a device does not offer a second Canvas2D backing store.
            if ((pages.length+1)*h > 1024) { full = true; break; }
            const sheet = document.createElement('canvas');
            sheet.width = 1024; sheet.height = h;
            page = sheet.getContext('2d');
            if (!page || page.isContextLost?.()) { full = true; break; }
            sheet.addEventListener('contextlost',reset);
            sheet.addEventListener('contextrestored',reset);
            pages.push(sheet); x = 0;
            page.textAlign = 'center'; page.textBaseline = 'middle';
            page.lineCap = page.lineJoin = 'round';
            page.font = ctx.font;
          }
          page.setTransform(dpi,0,0,dpi,x+width/2,h/2);
          render(page,tag,0,0);
          tile = {page,x,width,h};
          x += width; tiles.set(key,tile);
        }
        visible[i] = tile;
      }
    }
    for (let i=labels.length-1;i>=0;i--) {
      const tag = labels[i], {cx,cy} = tag, tile = visible[i];
      if (!tile || tile.page.isContextLost?.()) {
        if (tile) full = true;
        render(ctx,tag,cx,cy);
      } else {
        const {page,x,width,h} = tile;
        // Pixel-aligned 1:1 copy at fractional DPR too. Clip neither the
        // dashed exclusion border nor the first/last antialiased glyph.
        const u=Math.round(cx*dpi+matrix.e-width/2)-matrix.e;
        const v=Math.round(cy*dpi+matrix.f-h/2)-matrix.f;
        ctx.drawImage(page.canvas,x,0,width,h,u/dpi,v/dpi,width/dpi,h/dpi);
      }
    }
  }
  return {paint,reset};
}
