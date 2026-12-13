// WGS84 → Web Mercator with a local origin. World paths stay in city-sized
// coordinates so Canvas/Path2D floats don't jitter at building zooms.
const R = 6378137, RAD = Math.PI / 180;
const LNG = 49.4, LAT = 53.51;
const ORIGIN_Y = Math.asinh(Math.tan(LAT * RAD));
const M = R * Math.cos(LAT * RAD);
export const MIN_ZOOM = 9;
export const MAX_ZOOM = 21;
export const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
export const angle = value => ((value + 180) % 360 + 360) % 360 - 180;
const valueOr = (value, fallback) => Number.isFinite(value) ? value : fallback;
export const isPosition = p => Array.isArray(p) && Number.isFinite(p[0]) &&
  Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85.05113;
export const world = ([lon, lat]) => [
  (lon - LNG) * RAD * M, (ORIGIN_Y - Math.asinh(Math.tan(lat * RAD))) * M,
];
export const geographic = ([x, y]) => [
  x / (RAD * M) + LNG, Math.atan(Math.sinh(ORIGIN_Y - y / M)) / RAD,
];
const unitsPerPixel = zoom => (Math.PI * 2 * M) / (256 * 2 ** zoom);

export function cameraState(camera = {}, previous = {}) {
  const center = isPosition(camera.center) ? camera.center :
    isPosition(previous.center) ? previous.center : [LNG, LAT];
  return {
    center: center.slice(0, 2),
    zoom: clamp(valueOr(camera.zoom, previous.zoom ?? 11.6), MIN_ZOOM, MAX_ZOOM),
    pitch: clamp(valueOr(camera.pitch, previous.pitch ?? 0), 0, 68),
    bearing: angle(valueOr(camera.bearing, previous.bearing ?? 0)),
  };
}

// A true parallel projection: z is height in ground metres. Projecting
// vertices and unprojecting gestures use the same transform in plan and 3D.
export function makeProjection(camera, width, height) {
  const { center, zoom, bearing, pitch } = camera;
  const [x0, y0] = world(center);
  const c = Math.cos(bearing * RAD), s = Math.sin(bearing * RAD);
  const tilt = Math.cos(pitch * RAD), lift = Math.sin(pitch * RAD);
  const scale = 1 / unitsPerPixel(zoom);
  const mpp = unitsPerPixel(zoom) * R * Math.cos(center[1] * RAD) / M;
  const zx = c * scale, zy = s * scale, up = lift / mpp;
  const dx = width / 2 - zx * x0 - zy * y0;
  const dy = height / 2 - (zx * y0 - zy * x0) * tilt;
  const matrix = [zx, -zy * tilt, zy, zx * tilt, dx, dy];
  const xy = (x, y, z = 0) => [zx * x + zy * y + dx, (zx * y - zy * x) * tilt + dy - z * up];
  const inverse = ([x, y]) => {
    const u = (x - width / 2) / scale, v = (y - height / 2) / (scale * tilt);
    return [x0 + c * u - s * v, y0 + s * u + c * v];
  };
  const unproject = point => geographic(inverse(point));
  const project = pos => { const [x, y] = world(pos); return xy(x, y); };
  // The footprint may be below the frame while its roof is still visible.
  // Transform both half-extents (not a projected radius) and sweep upwards
  // by the same height in metres as xy(). Safe for holes and multipart roofs.
  const absX = Math.abs(zx), absY = Math.abs(zy);
  function visible(shape, heightM = 0, padding = 0) {
    const b = shape.bounds;
    const hx = (b[2] - b[0]) / 2, hy = (b[3] - b[1]) / 2;
    const [x,y] = shape.center;
    const u = zx*x + zy*y + dx;
    const rx = absX*hx + absY*hy + padding;
    if (u < -rx || u > width + rx) return false;
    const v = (zx*y - zy*x)*tilt + dy;
    const ry = (absY*hx + absX*hy)*tilt + padding;
    return v >= -ry && v <= height + ry + heightM*up;
  }
  // The axis-aligned bounds are a conservative GIS query, not the shape
  // selected by «Экран». Save all four corners for that explicit action.
  function corners(padding = 0, overhang = 0) {
    const [l, t, r, b] = [-padding, -padding, width + padding, height + padding + overhang];
    return [[l, t], [r, t], [r, b], [l, b]].map(unproject);
  }
  function bounds(padding = 0, overhang = 0) {
    const points = corners(padding,overhang);
    const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  function at(pos, pixel) {
    const [x, y] = world(pos), [u, v] = inverse(pixel);
    return geographic([x + x0 - u, y + y0 - v]);
  }
  return { camera, width, height, c, s, tilt, lift, up, scale, mpp, x0, y0,
    xy, inverse, matrix, project, unproject, corners, bounds, visible, at };
}

function padSize(padding, side) {
  const n = typeof padding === 'number' ? padding : padding?.[side];
  return Math.max(valueOr(n, 0), 0);
}
export function paddedCenter(width, height, padding) {
  const l = padSize(padding, 'left'), r = padSize(padding, 'right');
  const t = padSize(padding, 'top'), b = padSize(padding, 'bottom');
  return [clamp((l + width - r) / 2, 0, width), clamp((t + height - b) / 2, 0, height)];
}
// API padding clears application UI; the marker itself has an additional
// physical extent on either side of the pin (and a leader above the pin).
export function markerPadding(padding,width,height,factor=1) {
  const left=padSize(padding,'left'), right=padSize(padding,'right');
  const top=padSize(padding,'top'), bottom=padSize(padding,'bottom');
  const x=clamp((width-left-right)*.21,0,84*factor);
  const y=clamp((height-top-bottom)*.16,0,46*factor);
  return {left:left+x,right:right+x,top:top+y,bottom:bottom+y};
}
export function fitCamera(camera, coordinates, width, height, { padding = 60, maxZoom = 17 } = {}) {
  const pts = coordinates.filter(isPosition);
  if (!pts.length || width <= 0 || height <= 0) return camera;
  const p = makeProjection({ ...camera, zoom: 0 }, width, height);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const pos of pts) {
    const [x, y] = p.project(pos);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const spanX = Math.max(12, width - padSize(padding, 'left') - padSize(padding, 'right'));
  const spanY = Math.max(12, height - padSize(padding, 'top') - padSize(padding, 'bottom'));
  const zoom = Math.min(maxZoom, Math.log2(Math.min(spanX / (maxX - minX), spanY / (maxY - minY))));
  const target = cameraState({ ...camera, center: p.unproject([(minX + maxX) / 2, (minY + maxY) / 2]), zoom });
  target.center = makeProjection(target, width, height).at(target.center, paddedCenter(width, height, padding));
  return target;
}

// Return a round number of ground units, never projected metres.
export function scaleBar(mpp, width = 93) {
  const amount = mpp * width, base = 10 ** Math.floor(Math.log10(amount));
  const length = (amount >= 5 * base ? 5 : amount >= 2 * base ? 2 : 1) * base;
  return { pixels: length / mpp, label: length >= 1000 ? (length / 1000) + ' км' : length + ' м' };
}

export function zoomAt(camera, delta, pos, width, height) {
  const before = makeProjection(camera, width, height);
  const next = cameraState({ zoom: camera.zoom + delta }, camera);
  next.center = makeProjection(next, width, height).at(before.unproject(pos), pos);
  return next;
}
export function interpolate(a, b, t) {
  const u = t * t * (3 - 2 * t);
  const [ax, ay] = world(a.center), [bx, by] = world(b.center);
  // Zoom around the destination instead of sprinting across streets in the
  // last few frames. Target screen distance diminishes with the eased time.
  const dz = b.zoom - a.zoom;
  const travel = dz >= 0 ? 1 - (1-u) * 2 ** (-dz*u) : u * 2 ** (dz*(1-u));
  return {
    center: geographic([ax + travel * (bx - ax), ay + travel * (by - ay)]),
    zoom: a.zoom + u * (b.zoom - a.zoom), pitch: a.pitch + u * (b.pitch - a.pitch),
    bearing: angle(a.bearing + u * angle(b.bearing - a.bearing)),
  };
}
