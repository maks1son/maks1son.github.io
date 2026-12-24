// Local rectification of one cell. A quadrilateral, not the entire page, is
// mapped to a rectangle so a sloping grid cannot cut through a sign or a digit.
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

function percentile(hist, k) {
  let sum = 0;
  for (let i = 0; i < hist.length; ++i) if ((sum += hist[i]) >= k) return i;
  return 255;
}

export function sampleCell(page, [a, b, c, d], options = {}) {
  const mask = options.mask || page.mask;
  const width = Math.round((dist(a, b) + dist(d, c)) / 2);
  const height = Math.round((dist(a, d) + dist(b, c)) / 2);
  if (width < 3 || height < 3 || width * height > 6000000) return null;
  const pad = options.border ? Math.min(9, Math.max(2, Math.round(Math.min(width, height) * .062))) : 0;
  const gray = new Uint8Array(width * height).fill(255);
  const ink = new Uint8Array(width * height);
  const yCount = new Uint32Array(height);
  const line = (p, q, v, k) => p[k] + v * (q[k] - p[k]);
  for (let y = pad; y < height - pad; ++y) {
    const v = (y + .5) / height;
    const x0 = line(a, d, v, 0), y0 = line(a, d, v, 1);
    const dx = (line(b, c, v, 0) - x0) / width, dy = (line(b, c, v, 1) - y0) / width;
    for (let x = pad; x < width - pad; ++x) {
      const fx = x0 + dx * (x + .5), fy = y0 + dy * (x + .5);
      if (fx < 0 || fy < 0 || fx >= page.width - 1 || fy >= page.height - 1) continue;
      const px = Math.floor(fx), py = Math.floor(fy);
      const i = py * page.width + px;
      const u = fx - px, w = fy - py;
      const j = y * width + x;
      const upper = page.gray[i] * (1 - u) + page.gray[i + 1] * u;
      const lower = page.gray[i + page.width] * (1 - u) + page.gray[i + page.width + 1] * u;
      gray[j] = Math.round(upper * (1 - w) + lower * w);
      ink[j] = mask[Math.round(fy) * page.width + Math.round(fx)];
      yCount[y] += ink[j];
    }
  }
  // In the outer margin pick the nearest coherent line of ink, ignoring rules,
  // page edges and isolated speckles. Do not append it to the data matrix.
  let top = 0, bottom = height - 1;
  if (options.margin) {
    const bands = [];
    for (let y = 0; y < height; ++y) {
      if (yCount[y] < 4 || yCount[y] > width * .58) continue;
      if (!bands.length || y - bands.at(-1)[1] > 4) bands.push([y, y]);
      else bands.at(-1)[1] = y;
    }
    const substantial = bands.filter(([p, q]) => q - p >= 7 && q - p < 120);
    if (!substantial.length) return null;
    [top, bottom] = options.margin === 'before' ? substantial.at(-1) : substantial[0];
  }
  let x0 = width, y0 = height, x1 = -1, y1 = -1, n = 0;
  const black = new Uint32Array(256), white = new Uint32Array(256);
  for (let y = top; y <= bottom; ++y) {
    for (let x = 0; x < width; ++x) {
      const j = y * width + x;
      if (!ink[j]) { white[gray[j]]++; continue; }
      black[gray[j]]++;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      n++;
    }
  }
  if (n < 3 || x1 <= x0) return null;
  const dark = percentile(black, n * .12);
  const light = percentile(white, ((bottom - top + 1) * width - n) * .55);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const pixels = new Uint8ClampedArray(w * h);
  const bits = new Uint8Array(w * h);
  const range = Math.max(32, light - dark);
  for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) {
    const j = (y + y0) * width + x + x0;
    bits[y * w + x] = ink[j];
    pixels[y * w + x] = 255 * ((gray[j] - dark) / range - .045) * 1.1;
  }
  return { width: w, height: h, pixels, bits };
}

export function marginQuad(table, before) {
  const [a, b, c, d] = before ? table.cells[0].quad : table.cells.at(-1).quad;
  const line = before ? table.h[0] : table.h.at(-1);
  const left = table.ruled ? table.bounds[0] : 0;
  const right = table.ruled ? table.bounds[2] : table.maskWidth;
  const size = clamp(Math.round((dist(a, d) + dist(b, c)) * .7), 35, 180);
  const offset = before ? -size : 5;
  const end = before ? -5 : size;
  const point = (x, delta) => [x, line.b + line.m * x + delta];
  return [point(left, offset), point(right, offset), point(right, end), point(left, end)];
}

export function renderCell(sample, cap = 38, stretch = 1) {
  const { pixels, width, height } = sample;
  const raw = document.createElement('canvas');
  raw.width = width; raw.height = height;
  const ctx = raw.getContext('2d');
  const data = ctx.createImageData(width, height);
  for (let i = 0; i < pixels.length; ++i) {
    data.data[4 * i] = data.data[4 * i + 1] = data.data[4 * i + 2] = pixels[i];
    data.data[4 * i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  const scale = Math.min(5, cap / height, 3000 / (width * stretch));
  const w = Math.max(1, Math.round(width * scale * stretch)), h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  const margin = clamp(Math.round(h * .46), 8, 30);
  canvas.width = w + 2 * margin; canvas.height = h + 2 * margin;
  const out = canvas.getContext('2d');
  out.fillStyle = '#fff';
  out.fillRect(0, 0, canvas.width, canvas.height);
  out.imageSmoothingEnabled = true;
  out.imageSmoothingQuality = 'high';
  out.drawImage(raw, margin, margin, w, h);
  raw.width = 0;
  return canvas;
}

// Distinguish a dash, an explicit sign and a genuinely empty cell by the
// strokes themselves. Never infer sign or magnitude from another cell.
export function visibleSign(sample) {
  if (!sample) return '';
  const { width, height, bits } = sample;
  if (width >= 5 && width >= 3.5 * height) {
    // A wide, blurred word can have a nearly continuous baseline. A dash
    // must also look like one ink stroke through its entire thickness.
    let ink = 0, longest = 0;
    for (let y = 0; y < height; ++y) {
      let n = 0;
      for (let x = 0; x < width; ++x) n += bits[y * width + x];
      ink += n;
      longest = Math.max(longest, n);
    }
    if (longest >= .88 * width && ink >= (height <= 3 ? .66 : .74) * width * height) return '—';
  }
  let firstEnd = 0, min = height, max = -1;
  for (let x = 0; x < width; ++x) {
    let count = 0;
    for (let y = 0; y < height; ++y) if (bits[y * width + x]) {
      min = Math.min(min, y); max = Math.max(max, y);
      count++;
    }
    if (!count) break;
    firstEnd++;
  }
  const h = max - min + 1;
  if (firstEnd === width || firstEnd < height * .35 || min + max < .53 * height || min + max > 1.4 * height) return '';
  if (h <= .27 * height && firstEnd >= 2.5 * h) return '−';
  if (h < .5 * height || h > .88 * height || firstEnd < .7 * h || firstEnd > 1.35 * h) return '';
  const columns = new Uint32Array(firstEnd);
  let fullRow = false;
  for (let y = min; y <= max; ++y) {
    let n = 0;
    for (let x = 0; x < firstEnd; ++x) {
      n += bits[y * width + x];
      columns[x] += bits[y * width + x];
    }
    if (n >= .88 * firstEnd && Math.abs(y - (min + max) / 2) < .19 * h) fullRow = true;
  }
  if (fullRow && columns.some((n, x) => n >= .88 * h && Math.abs(x - firstEnd / 2) < .22 * firstEnd)) return '+';
  return '';
}

// Some Russian Tesseract models read a printed superscript as '?'. Isolate
// the raised glyph for a second digit-only pass. A title alone never supplies
// the unit of a data cell, nor do we assume a missing exponent.
export function lastSuperscript(sample) {
  const { bits, pixels, width, height } = sample;
  let left = width, top = height, bottom = 0;
  for (let x = width - 1; x >= 0; --x) {
    let ink = false;
    for (let y = 0; y < height; ++y) if (bits[y * width + x]) {
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      ink = true;
    }
    if (!ink) break;
    left = x;
  }
  const w = width - left, h = bottom - top + 1;
  if (!left || w < 3 || h < 5 || w > .65 * height || h > .7 * height || bottom > .78 * height) return null;
  const out = { width: w, height: h, pixels: new Uint8ClampedArray(w * h), bits: new Uint8Array(w * h) };
  for (let y = 0; y < h; ++y) {
    const i = (y + top) * width + left;
    out.pixels.set(pixels.subarray(i, i + w), y * w);
    out.bits.set(bits.subarray(i, i + w), y * w);
  }
  return out;
}

export function withoutFirstStroke(sample) {
  const { width, height, bits, pixels } = sample;
  function ink(x) {
    for (let y = 0; y < height; ++y) if (bits[y * width + x]) return true;
    return false;
  }
  let x = 0;
  while (x < width && ink(x)) ++x;
  while (x < width && !ink(x)) ++x;
  const w = width - x;
  if (w < 2) return null;
  const values = new Uint8ClampedArray(w * height);
  for (let y = 0; y < height; ++y) {
    values.set(pixels.subarray(y * width + x, (y + 1) * width), y * w);
  }
  return { width: w, height, pixels: values };
}

export function reconcileSign(raw, sign, independent) {
  if (sign !== '−' && sign !== '+') return null;
  const match = raw.match(/^[+—–−-]\s*[+—–−-]\s*(\d.*)$/u);
  const normalize = s => s.replace(/\s/g, '').replaceAll(',', '.');
  if (!match || !/^\d/.test(independent) || normalize(independent) !== normalize(match[1])) return null;
  return sign + match[1];
}
