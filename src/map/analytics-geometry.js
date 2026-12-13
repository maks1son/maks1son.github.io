// WGS84 positions are always [longitude, latitude], never [latitude, longitude].
export const RADIUS_M = 6_371_008.8;
const DEG = Math.PI / 180;
const EPS = 1e-10; // ≈11 μm, for floating-point error on a segment, not a search tolerance.

export function hasPosition(value) {
  return Array.isArray(value) && Number.isFinite(value[0]) && Number.isFinite(value[1])
    && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

/** Great-circle distance, not a walk time or a route. Unknown positions do not mean 0 m. */
export function distanceMeters(a, b) {
  if (!hasPosition(a) || !hasPosition(b)) return null;
  const h = Math.sin((b[1] - a[1]) * DEG / 2) ** 2
    + Math.cos(a[1] * DEG) * Math.cos(b[1] * DEG) * Math.sin((b[0] - a[0]) * DEG / 2) ** 2;
  return 2 * RADIUS_M * Math.asin(Math.sqrt(Math.min(1, h)));
}

function inBounds([x, y], [w, s, e, n]) {
  return y >= s && y <= n && (w <= e ? x >= w && x <= e : x >= w || x <= e);
}

function polygonTest(vertices) {
  if (!Array.isArray(vertices) || vertices.length < 3 || !vertices.every(hasPosition)) return () => false;
  const [x0, y0] = vertices[0];
  const base = vertices.find(([x, y]) => Math.abs(x - x0) > EPS || Math.abs(y - y0) > EPS);
  if (!base) return () => false;
  const bx = base[0] - x0;
  const by = base[1] - y0;
  let nonCollinear = false;
  const box = [x0, y0, x0, y0];
  const edges = [];
  let [u, v] = vertices.at(-1);
  for (const [x, y] of vertices) {
    const dx = x - u;
    const dy = y - v;
    if (Math.abs(dx) + Math.abs(dy) <= EPS) continue;
    if (Math.abs(bx * (y - y0) - by * (x - x0)) > EPS * (Math.abs(bx) + Math.abs(by))) nonCollinear = true;
    box[0] = Math.min(box[0], x - EPS);
    box[1] = Math.min(box[1], y - EPS);
    box[2] = Math.max(box[2], x + EPS);
    box[3] = Math.max(box[3], y + EPS);
    edges.push({ u, v, x, y, dx, dy, tolerance: EPS * (Math.abs(dx) + Math.abs(dy)) });
    u = x;
    v = y;
  }
  if (!nonCollinear) return () => false;
  return point => {
    if (!hasPosition(point) || !inBounds(point, box)) return false;
    const [px, py] = point;
    let inside = false;
    for (const { u, v, x, y, dx, dy, tolerance } of edges) {
      // Check the boundary before the half-open ray crossing (shared vertices count once).
      if (Math.abs(dx * (py - v) - dy * (px - u)) <= tolerance
        && px >= Math.min(u, x) - EPS && px <= Math.max(u, x) + EPS
        && py >= Math.min(v, y) - EPS && py <= Math.max(v, y) + EPS) return true;
      if ((v > py) !== (y > py) && px < u + (py - v) * dx / dy) inside = !inside;
    }
    return inside;
  };
}

export function inPolygon(point, vertices) {
  return polygonTest(vertices)(point);
}

/** Compile once per selection rather than recomputing the polygon bounds per house. */
export function areaTest(area) {
  if (!area) return () => true;
  if (area.type === 'polygon') return polygonTest(area.vertices);
  if (area.type === 'bounds') {
    // At a bearing the visible frame is not its enclosing bbox. Test the
    // fixed four corners in the same Mercator plane as the original frame;
    // dragging or rotating later must not change this geographical filter.
    if (Array.isArray(area.vertices)) {
      if (area.vertices.length!==4 || !area.vertices.every(hasPosition)) return () => false;
      const project=([x,y])=>[x,Math.asinh(Math.tan(y*DEG))/DEG];
      const contains=polygonTest(area.vertices.map(project));
      return point => hasPosition(point) && contains(project(point));
    }
    const b = area.bounds;
    if (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite)) {
      return point => hasPosition(point) && inBounds(point, b);
    }
  }
  if (area.type === 'radius' && Number.isFinite(area.meters) && area.meters >= 0 && hasPosition(area.center)) {
    return point => hasPosition(point) && distanceMeters(area.center, point) <= area.meters;
  }
  return () => false;
}
