// A soft 36 CSS px brush. Repeated drawImage calls (one per listing) cost
// several hundred ms on the CPU canvas for large samples. A 4 px coverage
// grid uses one composite per frame, independent of DPR. Four sub-cell phases
// per axis keep placement accurate to a CSS pixel even during a slow pan.
export const DENSITY_STEP = 4;
const radius = 36 / DENSITY_STEP;
const edge = 2 * radius + 1;

function stencil(phase) {
  const pattern = [];
  for (let y=-radius;y<=radius;y++) {
    for (let x=-radius;x<=radius;x++) {
      const t = Math.hypot(x + .5 - phase[0], y + .5 - phase[1]) / radius;
      if (t >= 1) continue;
      const alpha = t < .46 ? .32 - .18*t/.46 : .14*(1-t)/.54;
      // Source-over opacity of like-coloured samples is 1 - Π(1 - alpha).
      pattern.push({ x, y, depth:-Math.log1p(-alpha) });
    }
  }
  return pattern;
}

const masks = Array.from({length:DENSITY_STEP**2}, (_,i) =>
  stencil([(i%DENSITY_STEP)/DENSITY_STEP,Math.floor(i/DENSITY_STEP)/DENSITY_STEP]));

export function createDensityGrid(width, height) {
  const cols = Math.ceil(width/DENSITY_STEP), rows = Math.ceil(height/DENSITY_STEP);
  const stride = cols + edge*2;
  const depth = new Float32Array(stride * (rows + edge*2));
  function paint(p, points, dark, pixels) {
    depth.fill(0);
    for (const [x,y] of points) {
      const [u,v] = p.xy(x,y);
      if (u < -36 || v < -36 || u > p.width+36 || v > p.height+36) continue;
      const a = Math.round(u) + edge*DENSITY_STEP, b = Math.round(v) + edge*DENSITY_STEP;
      const base = Math.floor(b/DENSITY_STEP)*stride + Math.floor(a/DENSITY_STEP);
      const mask = masks[(b%DENSITY_STEP)*DENSITY_STEP + a%DENSITY_STEP];
      for (let i=0;i<mask.length;i++) {
        const sample = mask[i];
        depth[base + sample.y*stride + sample.x] += sample.depth;
      }
    }
    const [r,g,b] = dark ? [145,186,255] : [37,99,235];
    let j = 0;
    for (let row=0;row<rows;row++) {
      let i = (row+edge)*stride + edge;
      for (let col=0;col<cols;col++,i++) {
        pixels[j++] = r;
        pixels[j++] = g;
        pixels[j++] = b;
        // Keep streets and buildings visible even under very dense samples.
        pixels[j++] = depth[i] ? Math.min(174,Math.round(255*(1-Math.exp(-depth[i])))) : 0;
      }
    }
  }
  return { cols, rows, width, height, paint };
}
