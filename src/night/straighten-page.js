// Only rectify a bright sheet if all four edges are straight and surrounded
// by a darker margin. Leave scans and ordinary screenshots alone.
export function straightenPage(ctx, pixels, signal, faint=false) {
  const {width:w, height:h, data} = pixels;
  if (h < w || w < 500) return;
  function edge(vertical, reverse) {
    const length = vertical ? h : w, depth = vertical ? w : h;
    const points = [], light=faint ? 130 : 158;
    for (let j=0; j<=40; j++) {
      const along = Math.round(length*(0.2+j*0.015));
      const sample = offset => {
        const pos = reverse ? depth-1-offset : offset;
        return data[4*(vertical ? along*w+pos : pos*w+along)];
      };
      if (sample(0)>155) return;
      for(let k=4;k<depth*.18;k++) {
        if(sample(k)>light && sample(k)-sample(k-4)>(faint ? 30 : 48) && sample(k+6)>light) {
          points.push([along,reverse ? depth-1-k : k]); break;
        }
      }
    }
    if(points.length<(faint ? 35 : 38)) return;
    const mean = f=>points.reduce((s,p)=>s+f(...p),0)/points.length;
    const x=mean(a=>a), y=mean((a,b)=>b);
    const slope=mean((a,b)=>(a-x)*(b-y))/mean(a=>(a-x)**2);
    const intercept=y-slope*x;
    if(Math.abs(slope)>.16 || mean((a,b)=>Math.abs(a*slope+intercept-b))>(faint ? 3.5 : 1.8)) return;
    return {slope,intercept};
  }
  const left=edge(true,false),right=edge(true,true),top=edge(false,false),bottom=edge(false,true);
  if(!left||!right||!top||!bottom) return;
  function corner(v,horizontal) {
    const x=(v.intercept+v.slope*horizontal.intercept)/(1-v.slope*horizontal.slope);
    return [x,horizontal.intercept+horizontal.slope*x];
  }
  const [a,b,c,d]=[corner(left,top),corner(right,top),corner(left,bottom),corner(right,bottom)];
  if([a,b,c,d].some(([x,y])=>x<1||y<1||x>=w-2||y>=h-2)) return;
  const out=ctx.createImageData(w,h);
  for(let y=0;y<h;y++) {
    if(!(y%128)) signal?.throwIfAborted?.();
    const v=y/h, sx=a[0]+v*(c[0]-a[0]), sy=a[1]+v*(c[1]-a[1]);
    const dx=(b[0]+v*(d[0]-b[0])-sx)/w, dy=(b[1]+v*(d[1]-b[1])-sy)/w;
    for(let x=0;x<w;x++){
      const X=sx+x*dx,Y=sy+x*dy,i=Math.floor(X),j=Math.floor(Y),u=X-i,t=Y-j;
      const k=(j*w+i)*4, m=k+w*4;
      const gray=(1-t)*((1-u)*data[k]+u*data[k+4])+t*((1-u)*data[m]+u*data[m+4]);
      const dest=4*(y*w+x);
      out.data[dest]=out.data[dest+1]=out.data[dest+2]=x<8||y<8||x>=w-8||y>=h-8 ? 255 : gray;
      out.data[dest+3]=255;
    }
  }
  return out;
}

// A clipped page has no four corners. Find the angle that concentrates
// dark text pixels into lines, ignoring the margins and isolated marks.
export function deskewText(canvas) {
  const {width:w,height:h}=canvas;
  const scale=Math.min(1,800/w,1200/h);
  const probe=document.createElement("canvas");
  probe.width=w*scale;
  probe.height=h*scale;
  const ctx=probe.getContext("2d");
  ctx.drawImage(canvas,0,0,probe.width,probe.height);
  const {width,height,data}=ctx.getImageData(0,0,probe.width,probe.height);
  const points=[];
  for(let y=Math.ceil(height*.12);y<height*.88;y++)
    for(let x=Math.ceil(width*.18);x<width*.82;x++)
      if(data[4*(y*width+x)]<115) points.push(x-width/2,y);
  if(points.length<1000 || points.length>width*height*.3) return;
  const rows=new Uint32Array(height+width);
  function score(slope) {
    rows.fill(0);
    let sum=0;
    for(let i=0;i<points.length;i+=2) sum+=rows[Math.round(points[i+1]+width/2-slope*points[i])]++;
    return sum;
  }
  let best=score(0)*1.24, slope=0;
  for(let i=-40;i<=40;i++) {
    const value=score(i/200);
    if(value>best) { best=value; slope=i/200; }
  }
  if(Math.abs(slope)<.01) return;
  const out=document.createElement("canvas");
  out.width=w;
  out.height=h;
  const target=out.getContext("2d");
  target.fillStyle="white";
  target.fillRect(0,0,w,h);
  target.translate(w/2,h/2);
  target.rotate(-Math.atan(slope));
  target.drawImage(canvas,-w/2,-h/2);
  return out;
}

// Remove rules only when several long rows form a table.
export function clearRules({width:w,height:h,data}) {
  const horizontal=new Uint32Array(h), vertical=new Uint32Array(w);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    if(data[(y*w+x)*4]<120) { horizontal[y]++; vertical[x]++; }
  }
  const lines=horizontal.reduce((sum,k,y)=>sum+Number(k>w*.45 && (!y || horizontal[y-1]<=w*.45)),0);
  if(lines<5) return;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    if(Math.max(horizontal[y-2]||0,horizontal[y]||0,horizontal[y+2]||0)>w*.28 || Math.max(vertical[x-2]||0,vertical[x]||0,vertical[x+2]||0)>h*.28){
      const j=4*(y*w+x);
      data[j]=data[j+1]=data[j+2]=255;
    }
  }
  return true;
}
