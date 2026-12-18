// Only rectify a bright sheet if all four edges are straight and surrounded
// by a darker margin. Leave scans and ordinary screenshots alone.
export function straightenPage(ctx, pixels, signal) {
  const {width:w, height:h, data} = pixels;
  if (h < w || w < 500) return;
  function edge(vertical, reverse) {
    const length = vertical ? h : w, depth = vertical ? w : h;
    const points = [];
    for (let j=0; j<=40; j++) {
      const along = Math.round(length*(0.2+j*0.015));
      const sample = offset => {
        const pos = reverse ? depth-1-offset : offset;
        return data[4*(vertical ? along*w+pos : pos*w+along)];
      };
      if (sample(0)>155) return;
      for(let k=4;k<depth*.18;k++) {
        if(sample(k)>158 && sample(k)-sample(k-4)>48 && sample(k+6)>158) {
          points.push([along,reverse ? depth-1-k : k]); break;
        }
      }
    }
    if(points.length<38) return;
    const mean = f=>points.reduce((s,p)=>s+f(...p),0)/points.length;
    const x=mean(a=>a), y=mean((a,b)=>b);
    const slope=mean((a,b)=>(a-x)*(b-y))/mean(a=>(a-x)**2);
    const intercept=y-slope*x;
    if(Math.abs(slope)>.16 || mean((a,b)=>Math.abs(a*slope+intercept-b))>1.8) return;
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
