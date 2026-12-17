import {land,rivers} from './listing-physical-paths.js';
// Low-zoom physical orientation only; never substitute for local GIS/address geometry.
let geometry;
function compile(lines,world,polygons){
 const path=new Path2D();
 for(const coords of lines){
  for(let i=0;i<coords.length;i+=2){
   const [x,y]=world([coords[i]/10,Math.max(-85,Math.min(85,coords[i+1]/10))]);
   if(i===0)path.moveTo(x,y);else path.lineTo(x,y);
  }
  if(polygons)path.closePath();
 }
 return path;
}
export function drawRegionalBackground(ctx,view,palette,world){
 if(view.camera.zoom>7.0)return;
 if(!geometry)geometry=[compile(land,world,true),compile(rivers,world,false)];
 ctx.save();
 ctx.fillStyle=palette.water;ctx.globalAlpha=0.45;ctx.fillRect(0,0,view.width,view.height);ctx.globalAlpha=1;
 ctx.transform(...view.matrix);ctx.fillStyle=palette.ground;ctx.fill(geometry[0],'evenodd');ctx.strokeStyle=palette.waterEdge;ctx.lineWidth=0.85/view.scale;ctx.stroke(geometry[0]);ctx.stroke(geometry[1]);ctx.restore();
}
