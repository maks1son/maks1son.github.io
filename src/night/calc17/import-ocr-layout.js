// Deterministic, content-independent table geometry. All coordinates refer to
// the working raster. The original image, including its orientation, stays intact.
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const center = pair => (pair[0] + pair[1]) / 2;
const median = a => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0;
const at = (line, t) => line.b + line.m * t;
const horizontal = y => ({ b: y, m: 0 });

export function preparePage({ data, width, height }) {
  const count = width * height;
  if (data.length !== count * 4 || !count || count > 6000000) throw new Error('Выберите область меньшего размера.');
  const gray = new Uint8Array(count);
  let dark = 0;
  for (let i = 0; i < count; ++i) {
    const j = 4 * i;
    const g = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) / 256;
    gray[i] = 255 - (255 - g) * data[j + 3] / 255;
    if (gray[i] < 116) dark++;
  }
  // Use an adaptive mean rather than a page-wide threshold: phone photographs
  // can have bright and shadowed areas on opposite ends of one line.
  const inverted = dark > count / 2;
  const stride = width + 1;
  const sum = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (inverted) gray[i] = 255 - gray[i];
      row += gray[i];
      sum[(y + 1) * stride + x + 1] = sum[y * stride + x + 1] + row;
    }
  }
  const mask = new Uint8Array(count);
  const radius = clamp(Math.round(Math.max(width, height) / 75), 8, 28);
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius), bottom = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const left = Math.max(0, x - radius), right = Math.min(width, x + radius + 1);
      const areaSum = sum[bottom * stride + right] - sum[bottom * stride + left]
        - sum[top * stride + right] + sum[top * stride + left];
      const i = y * width + x;
      mask[i] = +(gray[i] + 24 < areaSum / ((right - left) * (bottom - top)));
    }
  }
  return { width, height, gray, mask, inverted, angle: 0 };
}

// A line is y=m*x+b; for vertical lines simply transpose the coordinate axes.
// Vote with thin, continuous strokes only, then fit the actual ink. Different
// boundaries need not be parallel (perspective) or run the full table width.
function rules(page, transposed) {
  const { width, height, mask } = page;
  const length = transposed ? height : width;
  const depth = transposed ? width : height;
  const minSpan = Math.max(38, Math.round(length * .115));
  const pixel = transposed ? (x, y) => mask[x * width + y] : (x, y) => mask[y * width + x];
  const near = (x, y) => pixel(x, y) || pixel(x, y - 1) || pixel(x, y + 1) || pixel(x, y - 2) || pixel(x, y + 2);
  const xs = [], ys = [];
  for (let x = 6; x < length - 6; x += 2) {
    for (let y = 0; y < depth; y++) {
      if (!pixel(x, y)) continue;
      const start = y;
      while (y + 1 < depth && pixel(x, y + 1)) ++y;
      const mid = Math.round((start + y) / 2);
      if (y - start <= 8 && (mid < 2 || mid > depth - 3 || (near(x - 6, mid) && near(x + 6, mid)))) {
        xs.push(x); ys.push(mid);
      }
    }
  }
  if (!xs.length || xs.length > 150000) return [];
  const steps = Math.ceil(.17 * length / 2);
  const pad = 2 * steps + 2;
  const hist = new Uint16Array(depth + 2 * pad);
  const peaks = [];
  for (let step = -steps; step <= steps; step++) {
    hist.fill(0);
    const m = 2 * step / length;
    for (let i = 0; i < xs.length; ++i) ++hist[pad + ys[i] - Math.round(xs[i] * m)];
    for (let j = 1; j < hist.length - 1; ++j) {
      if (hist[j] < hist[j - 1] || hist[j] <= hist[j + 1]) continue;
      const count = hist[j - 1] + hist[j] + hist[j + 1];
      if (count >= minSpan * .32) peaks.push({ b: j - pad, m, count });
    }
  }
  const lines = [];
  for (const peak of peaks.sort((a, b) => b.count - a.count).slice(0, 900)) {
    if (lines.some(l => Math.abs(l.b - peak.b) < 3 && Math.abs(at(l, length) - at(peak, length)) < 3)) continue;
    let start, end, n, sx, sy, sxx, sxy;
    function finish() {
      if (start === undefined || end - start < minSpan || n < .87 * (end - start)) return;
      const m = (n * sxy - sx * sy) / (n * sxx - sx * sx);
      const b = (sy - m * sx) / n;
      const fit = { b, m, start, end, n };
      const other = lines.find(l => {
        const a = Math.max(l.start, start), z = Math.min(l.end, end);
        return a < z && Math.abs(at(l, a) - at(fit, a)) < 4 && Math.abs(at(l, z) - at(fit, z)) < 4;
      });
      if (!other) lines.push(fit);
      else if (n > other.n) Object.assign(other, fit);
    }
    for (let x = 0; x < length; ++x) {
      const y = Math.round(at(peak, x));
      let first = Math.max(0, y - 2), last = Math.min(depth - 1, y + 2);
      while (first <= last && !pixel(x, first)) ++first;
      while (last >= first && !pixel(x, last)) --last;
      if (first > last) continue;
      if (start === undefined || x - end > 3) {
        finish();
        start = x;
        n = sx = sy = sxx = sxy = 0;
      }
      end = x;
      n++; sx += x; sxx += x * x; sy += (first + last) / 2; sxy += x * (first + last) / 2;
    }
    finish();
  }
  return lines;
}

function cross(h, v) {
  const x = (v.m * h.b + v.b) / (1 - v.m * h.m);
  return [x, at(h, x)];
}

function quad(h, v, r, c, lastRow = r, lastCol = c) {
  return [
    cross(h[r], v[c]), cross(h[r], v[lastCol + 1]),
    cross(h[lastRow + 1], v[lastCol + 1]), cross(h[lastRow + 1], v[c]),
  ];
}

function bounds(points) {
  const xs = points.map(point => point[0]), ys = points.map(point => point[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function ruledTables(page, horizontalLines, verticalLines) {
  if (horizontalLines.length > 300 || verticalLines.length > 300) return [];
  // Connected components distinguish tables on a page from the same set of
  // columns repeated farther down. A separator with no intersections is ignored.
  const neighbors = new Map();
  function edge(a, b) {
    if (!neighbors.has(a)) neighbors.set(a, []);
    neighbors.get(a).push(b);
  }
  for (const h of horizontalLines) for (const v of verticalLines) {
    const [x, y] = cross(h, v);
    if (x < h.start - 5 || x > h.end + 5 || y < v.start - 5 || y > v.end + 5) continue;
    edge(h, v); edge(v, h);
  }
  const seen = new Set(), tables = [];
  for (const first of horizontalLines) {
    if (seen.has(first)) continue;
    const component = new Set([first]);
    for (const line of component) {
      seen.add(line);
      for (const next of neighbors.get(line) || []) component.add(next);
    }
    const axis = (lines, mid) => lines.filter(line => component.has(line) && neighbors.get(line)?.length >= 2)
      .sort((a, b) => at(a, mid) - at(b, mid))
      .filter((line, i, all) => !i || at(line, mid) - at(all[i - 1], mid) >= 8);
    const h = axis(horizontalLines, (first.start + first.end) / 2);
    if (h.length < 3) continue;
    const v = axis(verticalLines, (h[0].b + h.at(-1).b) / 2);
    if (v.length < 3) continue;
    const rows = h.length - 1, columns = v.length - 1;
    const corners = quad(h, v, 0, 0, rows - 1, columns - 1);
    if (corners.some(([x, y]) => x < -5 || y < -5 || x > page.width + 5 || y > page.height + 5)) continue;
    tables.push({ h, v, bounds: bounds(corners), rows, columns, ruled: true });
  }
  return tables.sort((a, b) => a.bounds[1] - b.bounds[1] || a.bounds[0] - b.bounds[0]);
}

function separated(values, gap) {
  const out = [];
  for (let i = 0; i < values.length; ++i) {
    if (!values[i]) continue;
    const previous = out.at(-1);
    if (!previous || i - previous[1] > gap + 1) out.push([i, i]);
    else previous[1] = i;
  }
  return out;
}

// Estimate a common line of text on a borderless scan by concentrating ink
// into rows. Do not tilt a straight page for a marginal increase in score.
function textSlope(mask, width, height) {
  let total = 0;
  for (const bit of mask) total += bit;
  if (total < 50) return 0;
  const stride = Math.max(1, Math.ceil(total / 10000));
  const xs = [], ys = [];
  let k = 0;
  for (let i = 0; i < mask.length; ++i) {
    if (mask[i] && ++k % stride === 0) { xs.push(i % width - width / 2); ys.push(Math.floor(i / width)); }
  }
  const limit = Math.ceil(width * .07);
  const histogram = new Uint32Array(height + 2 * limit + 3);
  let best = 0, straight = 0, direction = 0;
  for (let step = -limit; step <= limit; ++step) {
    const m = step * 2 / width;
    histogram.fill(0);
    let score = 0;
    for (let i = 0; i < xs.length; ++i) {
      const index = limit + 1 + ys[i] - Math.round(m * xs[i]);
      score += 2 * histogram[index]++ + 1;
    }
    if (score > best) { best = score; direction = m; }
    if (!step) straight = score;
  }
  return best > straight * 1.12 && Math.abs(direction) * width >= 4 ? direction : 0;
}

// No full grid: find repeated whitespace gutters, preserving a missing cell
// when there are fewer text groups on an individual line. Single text lines,
// including captions and footnotes, are not injected as numeric rows.
function spacedTables(page, horizontalLines, ruled) {
  const { width, height } = page;
  const sourceMask = page.mask.slice();
  // A page can contain both a fully ruled grid and whitespace columns.
  // Exclude only the actual grid, leaving the other tables discoverable.
  for (const table of ruled) {
    const [x0, y0, x1, y1] = table.bounds;
    for (let y = Math.max(0, Math.floor(y0) - 3); y < Math.min(height, y1 + 4); ++y) {
      sourceMask.fill(0, y * width + Math.max(0, Math.floor(x0) - 3), y * width + Math.min(width, Math.ceil(x1) + 4));
    }
  }
  for (const line of horizontalLines) {
    for (let x = line.start; x <= line.end; ++x) {
      const y = Math.round(at(line, x));
      for (let t = y - 2; t <= y + 2; t++) sourceMask[t * width + x] = 0;
    }
  }
  const slope = textSlope(sourceMask, width, height);
  const mask = slope ? new Uint8Array(width * height) : sourceMask;
  if (slope) {
    for (let x = 0; x < width; ++x) {
      const dy = Math.round(slope * (x - width / 2));
      for (let y = Math.max(0, -dy); y < Math.min(height, height - dy); ++y) {
        mask[y * width + x] = sourceMask[(y + dy) * width + x];
      }
    }
  }
  const yProjection = new Uint32Array(height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; ++x) yProjection[y] += mask[y * width + x];
    if (yProjection[y] < 2 || yProjection[y] > width * .42) yProjection[y] = 0;
  }
  const bands = separated(yProjection, 3).filter(([a, b]) => b - a >= 5).map(([a, b]) => {
    const xProjection = new Uint32Array(width);
    for (let y = a; y <= b; ++y) for (let x = 0; x < width; ++x) xProjection[x] += mask[y * width + x];
    const groups = separated(xProjection, Math.max(7, Math.round((b - a) * 1.15)));
    return { a, b, groups };
  });
  const tables = [];
  let section = [];
  function flush() {
    if (section.length < 2) { section = []; return; }
    if (ruled.length) {
      // A paper edge, the title and a shadow can look like three additional
      // "rows" around a photographed grid. Require repeated, substantial ink
      // in at least two aligned columns before adding a second, unruled table.
      const visible = section.map(({ a, b, groups }) => groups.filter(([left, right]) => {
        if (right - left < 3) return false;
        let hits = 0, lines = 0;
        for (let y = a; y <= b; ++y) {
          let n = 0;
          for (let x = left; x <= right; ++x) n += mask[y * width + x];
          hits += n;
          if (n >= 2) lines++;
        }
        return lines >= .6 * (b - a + 1) && hits >= .085 * (right - left + 1) * (b - a + 1);
      }));
      const tolerance = median(section.map(row => row.b - row.a)) * 1.5;
      const aligned = (a, b) => Math.min(Math.abs(center(a) - center(b)), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) < tolerance;
      const repeats = visible.some((row, i) => row.length >= 2 && visible.slice(i + 1).some(next =>
        next.length >= 2 && row.filter(group => next.some(other => aligned(group, other))).length >= 2));
      if (!repeats) { section = []; return; }
    }
    const frequency = new Map();
    for (const band of section) {
      const count = band.groups.length;
      if (count >= 2) frequency.set(count, (frequency.get(count) || 0) + 1);
    }
    const [[columns]] = [...frequency].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const templates = section.filter(row => row.groups.length === columns);
    const centers = Array.from({ length: columns }, (_, c) => median(templates.map(row => center(row.groups[c]))));
    const rows = section.length;
    const h = [section[0].a - 4];
    for (let r = 1; r < rows; ++r) h.push((section[r - 1].b + section[r].a) / 2);
    h.push(section.at(-1).b + 4);
    const left = Math.min(...section.map(row => row.groups[0][0])) - 5;
    const right = Math.max(...section.map(row => row.groups.at(-1)[1])) + 5;
    const v = [left];
    for (let c = 1; c < columns; ++c) v.push((centers[c - 1] + centers[c]) / 2);
    v.push(right);
    const rowLines = h.map(y => ({ m: slope, b: y - slope * width / 2 }));
    const columnLines = v.map(horizontal);
    const corners = quad(rowLines, columnLines, 0, 0, rows - 1, columns - 1);
    tables.push({ h: rowLines, v: columnLines, bounds: bounds(corners), rows, columns, ruled: false, mask: sourceMask });
    section = [];
  }
  for (const [i, band] of bands.entries()) {
    const prev = section.at(-1);
    if (prev && band.a - prev.b > (band.b - band.a + prev.b - prev.a) * 2.5) flush();
    if (band.groups.length < 2) {
      const next = bands[i + 1];
      const template = section.find(row => row.groups.length >= 2);
      // Preserve an internal row with a label but no supplied values. A wide
      // caption or a line outside the table is not treated as an empty row.
      if (!template || !band.groups.length || !next || next.groups.length < 2 ||
          band.groups[0][1] > (template.groups[0][1] + template.groups[1][0]) / 2 ||
          band.groups[0][0] < template.groups[0][0] - 2 * (band.b - band.a) ||
          next.a - band.b > (band.b - band.a + next.b - next.a) * 2.5) {
        flush(); continue;
      }
    }
    section.push(band);
  }
  flush();
  return tables;
}

export function quarterTurn(page, angle) {
  const { width, height } = page;
  const gray = new Uint8Array(width * height), mask = new Uint8Array(width * height);
  for (let y = 0; y < height; ++y) for (let x = 0; x < width; ++x) {
    const j = angle === 90 ? x * height + height - 1 - y : (width - 1 - x) * height + y;
    gray[j] = page.gray[y * width + x];
    mask[j] = page.mask[y * width + x];
  }
  return { ...page, width: height, height: width, gray, mask, angle };
}

// A half turn keeps dimensions; the original raster retained by the UI is never modified.
export function halfTurn(page) {
  return {...page,gray:page.gray.slice().reverse(),mask:page.mask.slice().reverse(),angle:180};
}

export function mayBeSideways(page, tables) {
  if (page.angle || !tables.length) return false;
  return median(tables.map(({ bounds: [x0, y0, x1, y1], rows, columns }) =>
    (x1 - x0) / columns / ((y1 - y0) / rows))) <= .62;
}

function inspectOrientation(page, tables) {
  if (!mayBeSideways(page, tables)) return 0;
  let left = 0, right = 0;
  for (const { bounds: [x0, y0, x1, y1] } of tables) {
    for (let y = Math.ceil(y0); y < y1; ++y) {
      for (let x = 0; x < x0 - 4; ++x) left += page.mask[y * page.width + x];
      for (let x = Math.ceil(x1) + 4; x < page.width; ++x) right += page.mask[y * page.width + x];
    }
  }
  // If there is text in both margins it can be a caption and a footnote.
  // Let actual OCR compare both directions instead of betting on the longer.
  if (left + right < 30 || Math.min(left, right) > .1 * (left + right)) return 0;
  return left > right ? 90 : -90;
}

function hasBorder(page, line, a, b, vertical) {
  let hits = 0, n = 0;
  const margin = Math.max(2, (b - a) * .15);
  for (let t = Math.ceil(a + margin); t < b - margin; t++) {
    ++n;
    const pos = Math.round(at(line, t));
    for (let k = pos - 2; k <= pos + 2; k++) {
      if (page.mask[vertical ? t * page.width + k : k * page.width + t]) { ++hits; break; }
    }
  }
  return n < 3 || hits / n > .55;
}

function findCells(page, table) {
  const { h, v, rows, columns } = table;
  const cells = [], merges = [], occupied = Array.from({ length: rows }, () => []);
  const skipVertical = (r, c) => !hasBorder(page, v[c], cross(h[r], v[c])[1], cross(h[r + 1], v[c])[1], true);
  const skipHorizontal = (r, c) => !hasBorder(page, h[r], cross(h[r], v[c])[0], cross(h[r], v[c + 1])[0], false);
  for (let r = 0; r < rows; ++r) for (let c = 0; c < columns; ++c) {
    if (occupied[r][c]) continue;
    let endR = r, endC = c;
    if (table.ruled) {
      while (endC < columns - 1 && !occupied[r][endC + 1] && skipVertical(r, endC + 1)) ++endC;
      while (endR < rows - 1) {
        let full = true;
        for (let col = c; col <= endC; ++col) {
          if (occupied[endR + 1][col] || !skipHorizontal(endR + 1, col) || (col > c && !skipVertical(endR + 1, col))) full = false;
        }
        if (!full) break;
        ++endR;
      }
    }
    if (endR > r || endC > c) merges.push([r, c, endR, endC]);
    for (let i = r; i <= endR; ++i) for (let j = c; j <= endC; ++j) occupied[i][j] = true;
    cells.push({ r, c, quad: quad(h, v, r, c, endR, endC) });
  }
  return { cells, merges };
}

export function detectTables(page, { inferFromMargin = true } = {}) {
  const h = rules(page, false), v = rules(page, true);
  let tables = ruledTables(page, h, v);
  const angle = inferFromMargin && inspectOrientation(page, tables);
  if (angle) return detectTables(quarterTurn(page, angle));
  tables = [...tables, ...spacedTables(page, h, tables)]
    .sort((a, b) => a.bounds[1] - b.bounds[1] || a.bounds[0] - b.bounds[0]);
  if (tables.length > 32 || tables.reduce((n, t) => n + t.rows * t.columns, 0) > 1600) {
    throw new Error('Слишком много ячеек. Выберите одну таблицу или меньшую область.');
  }
  for (const table of tables) Object.assign(table, findCells(page, table));
  return { page, tables };
}

export function originalRegion(page, [x0, y0, x1, y1]) {
  const { width, height, angle } = page;
  // Invert pixel indices (0…N-1), not edge coordinates. Round endpoints
  // before subtracting so a crop can never run past 100% through rounding.
  const rect = angle === 90 ? [y0, width - 1 - x1, y1, width - 1 - x0]
    : angle === -90 ? [height - 1 - y1, x0, height - 1 - y0, x1] : angle === 180 ? [width-1-x1, height-1-y1, width-1-x0, height-1-y0] : [x0, y0, x1, y1];
  const [left, top, right, bottom] = rect.map((v, i) => {
    const length = (i % 2 === 0) !== (Math.abs(angle) === 90) ? width : height;
    return Math.round(clamp(v / length, 0, 1) * 10000);
  });
  return [left / 100, top / 100, (right - left) / 100, (bottom - top) / 100];
}
