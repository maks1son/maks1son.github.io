import { clamp } from './renderer-geometry.js';

// A palette is a visual *legend*, not an inference about what a wall is made
// of. The concrete, chalk and limestone tones group similar housing stock.
// This module writes neither to a feature nor to the point / report model.
function swatch(shade,side,sun,roof,pier) {
  return {wall:[shade,side,sun],roof,pier};
}
const day={
  chalk:   swatch('#9ca9b5','#c1c6c9','#e4e5e2','#d4d7d6','#aeafa6'),
  mineral: swatch('#a9a8a7','#c9c6be','#e4dbcb','#dad5cd','#b9ac9d'),
  stone:   swatch('#b8afa4','#d4c6b5','#e7dac4','#ddd4c6','#be9d7f'),
  oak:     swatch('#928781','#b29d87','#d1b393','#d3c4b8','#ab8b6a'),
  brick:   swatch('#a58f87','#c6a894','#dfbea3','#d7c6bb','#b78670'),
  pearl:   swatch('#a5adb3','#c1ccce','#d8e0df','#cbd7d9','#9eb6ba'),
  civic:   swatch('#9ea9ac','#c3c6bc','#e2dfc9','#d5d9ca','#9baf9c'),
  shop:    swatch('#a5a3a4','#c5bdb9','#e3d8d0','#dbd3cb','#b7a39c'),
  zinc:    swatch('#84959e','#a6b3b9','#c7ced1','#bfcdd2','#8ea8b0'),
  neutral: swatch('#929fa8','#b0b9bb','#c6cbc8','#cbd0cf','#9faeaf'),
};
const night={
  chalk:   swatch('#203146','#2b4157','#394e64','#4b617a','#47647e'),
  mineral: swatch('#28374a','#344456','#425064','#525f73','#4a6074'),
  stone:   swatch('#2b3646','#3c4656','#484f5e','#5a606b','#6d6968'),
  oak:     swatch('#33323e','#40414d','#504c50','#5c5b60','#665f57'),
  brick:   swatch('#342f3d','#433d4d','#524952','#615b64','#745e5e'),
  pearl:   swatch('#24394a','#2c4556','#38505e','#466375','#3a6470'),
  civic:   swatch('#243941','#2d4551','#3a5059','#4c626b','#476f6b'),
  shop:    swatch('#303447','#3b4052','#464d5f','#575e6d','#635e70'),
  zinc:    swatch('#203446','#2d4056','#384e62','#486074','#385369'),
  neutral: swatch('#203245','#283c51','#334859','#44596d','#36536b'),
};
const finish=new Map([
  ['brick','brick'],['silicate_brick','mineral'],['concrete','chalk'],['cement_block','chalk'],
  ['block','mineral'],['plaster','chalk'],['porcelain_stoneware','mineral'],
  ['stone','stone'],['sandstone','stone'],['metal','zinc'],['metal_plates','zinc'],
  ['wood','oak'],['timber_framing','oak'],['glass','pearl'],
]);
const covering=new Map([
  ['metal','zinc'],['metal_sheet','zinc'],['zinc','zinc'],['eternit','neutral'],
  ['tar_paper','neutral'],['asphalt','neutral'],['asphalt_shingle','neutral'],['slate','zinc'],
  ['concrete','chalk'],['copper','civic'],['grass','civic'],['roof_tiles','brick'],['glass','pearl'],
]);

function stock(volume) {
  switch (volume.type) {
  case 'block': return !volume.levels ? 'mineral' : volume.levels<=5 ? 'stone' :
    volume.levels<=10 ? 'mineral' : 'chalk';
  case 'civic': return 'civic';
  case 'house': return 'stone';
  case 'retail': return 'shop';
  case 'industry': case 'canopy': case 'garage': return 'zinc';
  default: return 'neutral';
  }
}
export function materialFor(properties,volume,dark) {
  const tones=dark ? night : day;
  const facade=tones[finish.get(properties.material) || stock(volume)];
  const cover=covering.get(properties.roofMaterial);
  return cover ? {...facade,roof:tones[cover].roof} : facade;
}

function ramp(a,b,x) {
  const t=clamp((x-a)/(b-a),0,1);
  return t*t*(3-2*t);
}

// Both axes must resolve a bay. A long wall seen edge-on or a low pitch can
// otherwise compress the openings to horizontal or vertical interference bands.
export function windowVisibility(bayPx,floorPx) {
  return ramp(2.7,5.7,bayPx)*ramp(3.15,6.2,floorPx);
}

const glazed=new Set(['block','house','civic','retail']);
// Sizes below are graphic rhythms in wall coordinates, not apartment plans.
// One strip of recessed glazing per section, grouped or offset on wider slabs.
// No entrances, individual dwellings, or estimates of the number of storeys.
function facadePattern(length,height,rows,type) {
  const block=type==='block', ribbon=type==='retail'||type==='civic';
  const tower=block && rows>=11;
  const sections=block ? clamp(Math.round(length/(tower?24:20)),1,20) : 1;
  const span=length/sections;
  const bays=clamp(Math.round(span/(ribbon?4.7:tower?3.4:3.85)),1,Math.floor(96/sections));
  const step=span/bays, floor=height/rows;
  const glass=new Path2D(), mullions=new Path2D(), loggias=new Path2D(), returns=new Path2D();
  const rails=new Path2D(), reveal=new Path2D(), seams=new Path2D(), piers=new Path2D();
  const wings=new Path2D(), sills=new Path2D();
  for (let k=0;k<sections;k++) {
    const start=k*span, reverse=k%2===1;
    if (k) {
      seams.rect(start-.13,0,.26,height);
      piers.rect(start+.13,.34,.29,height-.66);
    }
    const panel=Math.floor((bays-1)/2);
    const recessed=block && rows>=4 && bays>=4 && length>11;
    const accent=recessed ? (tower ? panel : Math.max(1,panel-1)) : -1;
    for (let b=0;b<bays;b++) {
      const i=reverse ? bays-b-1 : b, left=start+i*step;
      const recess=b===accent || (recessed && tower && bays>=7 && b===accent+1);
      const end=block && (b===0 || b===bays-1);
      const width=ribbon ? .72 : recess ? .79 : end ? .4 : b%2 ? .54 : .45;
      const w=step*width, x=left+(step-w)/2;
      if (recess) {
        loggias.rect(left+.08,floor*.31,step-.16,height-floor*.45);
        returns.rect(left+.08,floor*.31,.27,height-floor*.45);
        piers.rect(left+step-.26,floor*.31,.2,height-floor*.45);
      } else if (block && (tower ? end : b===bays-1 && k%2===1)) {
        wings.rect(left+.12,.18,step-.24,height-.45);
      }
      for (let j=0;j<rows;j++) {
        const h=floor*(recess ? .55 : ribbon ? .54 : .43);
        const y=floor*(j+(recess ? .31 : .34));
        glass.rect(x,y,w,h);
        reveal.rect(x,y+h-.14,w,.14);
        reveal.rect(x,y,.085,h);
        sills.rect(x-.08,y-.085,w+.16,.085);
        if (w>1.3) mullions.rect(x+w*(ribbon ? .5 : .58),y,.08,h);
        if (recess && j) rails.rect(left+.01,y-.57,step-.02,.53);
      }
    }
  }
  return {glass,mullions,loggias,returns,rails,reveal,seams,piers,wings,sills,step};
}

const ink = { pane:.72, joint:.65, recess:.65, pier:.52, rail:.68, fine:8.4 };

export function facade(ctx,p,a,dx,dy,edge,item,theme,detail) {
  const {height,base,volume,rows,material,sketch}=item, {length,sun}=edge;
  const h=height-base, u=a[0], v=a[1]-base*p.up;
  const width=Math.abs(dx), lift=h*p.up;
  ctx.fillStyle=material.wall[sun];
  if (!detail || width<5 || lift<6) {
    ctx.beginPath();
    ctx.moveTo(u,v); ctx.lineTo(u+dx,v+dy);
    ctx.lineTo(u+dx,v+dy-lift); ctx.lineTo(u,v-lift);
    ctx.closePath(); ctx.fill();
    return;
  }
  ctx.save();
  ctx.transform(dx/length,dy/length,0,-p.up,u,v);
  const bleed=Math.min(.09,.24*length/width);
  ctx.fillRect(-bleed,0,length+2*bleed,h);
  const alpha=ctx.globalAlpha;
  if (!sketch && lift>15 && width>13 && ctx.createLinearGradient) {
    // Broad ambient occlusion below the cornice and near the pavement.
    const soft=ctx.createLinearGradient(0,0,0,h);
    if (soft?.addColorStop) {
      soft.addColorStop(0,theme.soffit); soft.addColorStop(.31,'transparent');
      soft.addColorStop(.94,'transparent'); soft.addColorStop(1,theme.section);
      ctx.fillStyle=soft; ctx.fillRect(0,0,length,h);
    }
  }
  if (!sketch) {
    ctx.fillStyle=theme.soffit;
    ctx.fillRect(0,0,length,Math.min(h*.11,.46));
    ctx.fillRect(0,h-.32,length,.32);
    ctx.fillStyle=theme.rim; ctx.globalAlpha=alpha*.7;
    ctx.fillRect(0,h-.11,length,.11);
  }
  const {type}=volume;
  const pattern=rows && glazed.has(type) && length>3.7 &&
    lift/rows>3.15 && width/length>.72;
  if (pattern) {
    const f=edge.pattern ??= facadePattern(length,h,rows,type);
    const pixels=f.step*width/length;
    const strength=windowVisibility(pixels,lift/rows)*alpha;
    if (strength>.005) {
      ctx.globalAlpha=strength*ink.pier; ctx.fillStyle=material.pier; ctx.fill(f.wings);
      ctx.globalAlpha=strength*ink.recess; ctx.fillStyle=theme.soffit; ctx.fill(f.loggias);
      ctx.globalAlpha=strength*ink.pane; ctx.fillStyle=theme.window; ctx.fill(f.glass);
      if (!sketch && pixels>4.5) {
        ctx.globalAlpha=strength*ink.joint; ctx.fillStyle=theme.section; ctx.fill(f.seams); ctx.fill(f.returns);
        ctx.globalAlpha=strength*ink.rail; ctx.fillStyle=theme.rim; ctx.fill(f.rails);
        ctx.globalAlpha=strength*ink.pier; ctx.fill(f.piers);
        if (detail>1 && pixels>ink.fine) {
          const close=strength*ramp(ink.fine,ink.fine+5,pixels);
          ctx.globalAlpha=close*.77; ctx.fillStyle=theme.soffit; ctx.fill(f.reveal);
          ctx.globalAlpha=close*.72; ctx.fillStyle=theme.rim; ctx.fill(f.mullions);
          ctx.globalAlpha=close*.57; ctx.fill(f.sills);
        }
      }
    }
  }
  if (!sketch && length>8 && (type==='generic'||type==='industry'||(!pattern && (type==='block'||type==='civic')))) {
    // Without an explicit floor count only full-height vertical joints are allowed.
    const count=Math.max(1,Math.round(length/(type==='industry'?8:15)));
    const step=length/count;
    for (let j=1;j<count;j++) {
      ctx.globalAlpha=alpha*.47; ctx.fillStyle=theme.section;
      ctx.fillRect(j*step-.18,0,.36,h);
      ctx.globalAlpha=alpha*.3; ctx.fillStyle=theme.rim;
      ctx.fillRect(j*step+.18,0,Math.min(.5,step*.12),h);
    }
  }
  ctx.restore();
}

// Relief stays within the actual roof polygon and never changes hit testing,
// reported height or extrusion. Don't force a single ridge on a bent slab.
export function ridgeFrame(shape) {
  if (shape.rings.length!==1) return null;
  const points=shape.rings[0].points;
  let best=0, ax=1, ay=0, area=0, a=points.at(-1);
  for (const b of points) {
    const dx=b[0]-a[0], dy=b[1]-a[1], length=Math.hypot(dx,dy);
    if (length>best) { best=length; ax=dx/length; ay=dy/length; }
    area+=(a[0]-shape.center[0])*(b[1]-shape.center[1])-(b[0]-shape.center[0])*(a[1]-shape.center[1]);
    a=b;
  }
  let x0=Infinity, x1=-Infinity, y0=Infinity, y1=-Infinity;
  for (const [x,y] of points) {
    const u=x*ax+y*ay, v=-x*ay+y*ax;
    x0=Math.min(x0,u); x1=Math.max(x1,u); y0=Math.min(y0,v); y1=Math.max(y1,v);
  }
  const w=x1-x0, h=y1-y0;
  if (w<2 || h<2 || Math.abs(area)*.5<w*h*.9) return null;
  return {ax,ay,x:ax*x0-ay*y0,y:ay*x0+ax*y0,w,h};
}

function pitchRoof(ctx,p,item,theme) {
  const {shape,roofShape}=item;
  if (!roofShape || roofShape==='flat') return;
  if (shape.ridge===undefined) shape.ridge=ridgeFrame(shape);
  if (!shape.ridge) return;
  const {ax,ay,x,y,w,h}=shape.ridge;
  const hip=roofShape==='hipped'||roofShape==='mansard'||roofShape==='pyramidal'||roofShape==='half-hipped';
  const inset=roofShape==='pyramidal' ? w/2 : hip ? Math.min(h*(roofShape==='half-hipped' ? .24 : .48),w*.48) : 0;
  const mid=roofShape==='saltbox'?h*.38:h*.5;
  ctx.save();
  ctx.transform(ax,ay,-ay,ax,x,y);
  const cap=ctx.globalAlpha;
  if (roofShape==='dome'||roofShape==='round'||roofShape==='onion') {
    const wash=ctx.createLinearGradient(0,0,0,h);
    wash.addColorStop(0,theme.soffit); wash.addColorStop(.5,theme.rim); wash.addColorStop(1,theme.soffit);
    ctx.globalAlpha=cap*.42; ctx.fillStyle=wash; ctx.fillRect(0,0,w,h);
  } else if (roofShape==='skillion') {
    ctx.globalAlpha=cap*.4; ctx.fillStyle=theme.section; ctx.fillRect(0,0,w,h);
  } else {
    const facet=(k,a,b,c,d,e,f,g,i)=>{
      ctx.fillStyle=k>0 ? theme.rim : theme.soffit;
      ctx.globalAlpha=cap*(k>0 ? .12+.22*k : .24-.56*k);
      ctx.beginPath(); ctx.moveTo(a,b); ctx.lineTo(c,d); ctx.lineTo(e,f); ctx.lineTo(g,i);
      ctx.closePath(); ctx.fill();
    };
    const side=.94*ay-.34*ax, end=-.94*ax-.34*ay;
    facet(-side,0,0,w,0,w-inset,mid,inset,mid);
    facet(side,0,h,w,h,w-inset,mid,inset,mid);
    if (inset) {
      facet(-end,0,0,inset,mid,0,h,0,0);
      facet(end,w,0,w-inset,mid,w,h,w,0);
    }
    if (w>2*inset) {
      ctx.globalAlpha=cap*.65; ctx.strokeStyle=theme.rim;
      ctx.lineWidth=clamp(.17*p.scale,.52,1.8)/p.scale;
      ctx.beginPath(); ctx.moveTo(inset,mid); ctx.lineTo(w-inset,mid); ctx.stroke();
    }
  }
  ctx.restore();
}

export function paintCornice(ctx,p,item,theme) {
  const {shape,height}=item;
  ctx.save(); ctx.translate(0,-height*p.up); ctx.transform(...p.matrix);
  ctx.clip(shape.path,'evenodd');
  pitchRoof(ctx,p,item,theme);
  if (!item.sketch && item.roofShape==='flat' && p.scale>3.1 && shape.diagonal>13) {
    // Inside edge of a flat slab. No guessed vents or mechanical penthouses.
    ctx.save(); ctx.translate(.47,.17);
    ctx.strokeStyle=theme.soffit; ctx.globalAlpha*=.55;
    ctx.lineWidth=.9; ctx.stroke(shape.path); ctx.restore();
  }
  ctx.strokeStyle=theme.section; ctx.lineWidth=clamp(1.7+.95*p.scale,2.9,8)/p.scale; ctx.stroke(shape.path);
  ctx.strokeStyle=theme.rim; ctx.lineWidth=clamp(.78+.36*p.scale,1.25,4)/p.scale; ctx.stroke(shape.path);
  ctx.restore();
}
