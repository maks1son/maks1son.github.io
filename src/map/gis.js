// Срез OpenStreetMap (ODbL), см. docs/map-data.md. Системы координат на выходе:
// WGS84 GeoJSON [долгота, широта]; bbox = [запад, юг, восток, север].
import { addressIndex, checkAbort } from './gis-address.js';
import { dataset } from './gis-manifest.js';

export { parseMapAddress } from './gis-address.js';
const LAYERS = ['land','roads','buildings','districts','pois','addresses'];
const BACKGROUND = { bgRoads:'roads', bgLand:'land' };
const TYPES = ['Point','LineString','Polygon','MultiPolygon'];
const CACHE = 'rusocenka-map-public-odbl-v1';
const invalid = () => new Error('Геоданные Тольятти отсутствуют или повреждены. Повторите загрузку карты.');
let pending;

function expandFeature(layer, [id,kind,name,mode,data,extra], meta) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  const [offsetX, offsetY] = meta.origin;
  const { scale } = meta;
  function point(x,y) {
    const lon = (x + offsetX) / scale, lat = (y + offsetY) / scale;
    if (lon < box[0]) box[0] = lon;
    if (lat < box[1]) box[1] = lat;
    if (lon > box[2]) box[2] = lon;
    if (lat > box[3]) box[3] = lat;
    return [lon,lat];
  }
  function line(arr) {
    let x = 0, y = 0;
    const points = new Array(arr.length / 2);
    for (let i=0; i<arr.length; i+=2) points[i/2] = point(x+=arr[i], y+=arr[i+1]);
    return points;
  }
  const polygon = rings => rings.map(line);
  const coordinates = mode===0 ? point(...data) : mode===1 ? line(data) :
    mode===2 ? polygon(data) : data.map(polygon);
  if (!TYPES[mode] || !box.every(Number.isFinite)) throw invalid();
  const feature = { type:'Feature', id, bbox: box, geometry:{ type:TYPES[mode], coordinates },
    properties:{ layer, kind, name, source:meta.source, ...extra } };
  // Only original footprints enter the grid, address lookup and 2D plan. If
  // present, parts replace the whole parent in 3D; a residual piece is explicit.
  if (extra?.parts) {
    if (layer!=='buildings' || !Array.isArray(extra.parts) || !extra.parts.length) throw invalid();
    delete feature.properties.parts;
    feature.parts=extra.parts.map(row=>{
      if (!Array.isArray(row) || ![2,3].includes(row[3]) ||
          row[5]?.parentId!==id || row[5].parts) throw invalid();
      return expandFeature(layer, row, meta);
    });
  }
  return feature;
}

function overlaps(a,b) {
  return a[0]<=b[2] && a[2]>=b[0] && a[1]<=b[3] && a[3]>=b[1];
}

// Each layer has its own grid. Large features spanning more than one cell are
// returned once; IDs may be shared across layers by the same OSM element.
function buildSpatialIndex(geo, layerNames = LAYERS) {
  const [west,south] = geo.meta.bbox;
  const gridX = x => Math.floor((x-west)*50);
  const gridY = y => Math.floor((y-south)*100);
  const indices = new Map();
  for (const layer of layerNames) {
    const map = new Map();
    const features = geo[layer];
    const seen = new Uint32Array(features.length);
    for (let i=0; i<features.length; i++) {
      const [x0,y0,x1,y1] = features[i].bbox;
      const endX = gridX(x1), endY = gridY(y1);
      for (let y=gridY(y0); y<=endY; y++) {
        for (let x=gridX(x0); x<=endX; x++) {
          const key = y*1024+x;
          if (!map.has(key)) map.set(key,[]);
          map.get(key).push(i);
        }
      }
    }
    indices.set(layer, {map, seen, features});
  }
  let ticket = 0;
  return function query(bounds=geo.meta.bbox, layers=LAYERS, { kinds }={}) {
    if (!Array.isArray(bounds) || bounds.length!==4 || !bounds.every(Number.isFinite) ||
        bounds[0]>bounds[2] || bounds[1]>bounds[3] || !overlaps(bounds,geo.meta.bbox)) return [];
    ticket = (ticket+1) >>> 0;
    if (!ticket) {
      for (const {seen} of indices.values()) seen.fill(0);
      ticket=1;
    }
    const [x0,y0,x1,y1] = bounds;
    const col0=gridX(Math.max(x0,west)), row0=gridY(Math.max(y0,south));
    const col1=gridX(Math.min(x1,geo.meta.bbox[2])), row1=gridY(Math.min(y1,geo.meta.bbox[3]));
    const out = [];
    const filter = kinds ? new Set(kinds) : null;
    for (const layer of typeof layers==='string' ? [layers] : layers) {
      const index=indices.get(layer);
      if (!index) continue;
      const {map, seen, features} = index;
      for (let y=row0;y<=row1;y++) for (let x=col0;x<=col1;x++) {
        const ids=map.get(y*1024+x);
        if (!ids) continue;
        for (const i of ids) {
          if (seen[i]===ticket) continue;
          seen[i]=ticket;
          const feature=features[i];
          if (overlaps(bounds, feature.bbox) && (!filter || filter.has(feature.properties.kind))) out.push(feature);
        }
      }
    }
    return out;
  };
}

// A horizontal stripe index keeps point-in-district queries proportional
// to the number of nearby crossings, not every vertex of the city limits.
function districtIndex(districts) {
  const stripe = y => Math.floor(y*1000);
  const zones = districts.map(({bbox, geometry, properties}) => {
    const stripes = new Map();
    const polygons = geometry.type==='Polygon' ? [geometry.coordinates] : geometry.coordinates;
    for (const rings of polygons) for (const ring of rings) {
      for (let i=1; i<ring.length; i++) {
        const [ax,ay]=ring[i-1], [bx,by]=ring[i];
        const from=stripe(Math.min(ay,by)), to=stripe(Math.max(ay,by));
        const edge=[ax,ay,bx,by];
        for (let k=from; k<=to; k++) {
          if (!stripes.has(k)) stripes.set(k,[]);
          stripes.get(k).push(edge);
        }
      }
    }
    return { bbox, stripes, name:properties.name };
  });
  return function districtAt(coords) {
    if (!Array.isArray(coords) || coords.length!==2 || !coords.every(Number.isFinite)) return '';
    const [x,y]=coords;
    for (const { bbox, stripes, name } of zones) {
      if (x<bbox[0] || x>bbox[2] || y<bbox[1] || y>bbox[3]) continue;
      let inside=false;
      for (const [ax,ay,bx,by] of stripes.get(stripe(y)) || []) {
        if (x>=Math.min(ax,bx) && x<=Math.max(ax,bx) && y>=Math.min(ay,by) && y<=Math.max(ay,by) &&
            Math.abs((x-ax)*(by-ay)-(y-ay)*(bx-ax)) < 1e-14) return name;
        if ((ay>y)!==(by>y) && x < (bx-ax)*(y-ay)/(by-ay)+ax) inside=!inside;
      }
      if (inside) return name;
    }
    return '';
  };
}

export function createGeography(features) {
  const geo = { meta:features.meta };
  for (const layer of LAYERS) geo[layer]=features[layer] || [];
  geo.query=buildSpatialIndex(geo);
  // Only the two drawing passes can request the unnamed backdrop. It is
  // kept out of geo.roads, geo.query, street search, POIs and building hits.
  if (features.bgRoads || features.bgLand) {
    const backdrop=buildSpatialIndex({meta:geo.meta,roads:features.bgRoads || [],
      land:features.bgLand || []}, ['roads','land']);
    geo.mapQuery=(bounds,layer,options) => {
      const current=geo.query(bounds,layer,options);
      if (layer!=='roads' && layer!=='land') return current;
      const outside=backdrop(bounds,layer,options);
      return outside.length ? current.concat(outside) : current;
    };
  }
  geo.districtAt=districtIndex(geo.districts);
  geo.contains=coords=>Boolean(geo.districtAt(coords));
  Object.assign(geo, addressIndex(geo.addresses, geo.roads, geo.districtAt, geo.meta));
  return geo;
}

async function validate(bytes) {
  if (!bytes || bytes.byteLength!==dataset.bytes) throw invalid();
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
    const hash=Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
    if (hash!==dataset.sha256) throw invalid();
  }
  return bytes;
}

export async function decodeGeography(bytes) {
  await validate(bytes);
  if (typeof DecompressionStream!=='function') {
    throw new Error('Для локальной карты нужен браузер с поддержкой распаковки gzip.');
  }
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const packed=await new Response(stream).json();
  const {meta}=packed;
  if (meta?.format!==1 || meta.scale!==10000000 || !meta.bbox?.every(Number.isFinite)) throw invalid();
  for (const layer of [...LAYERS,...Object.keys(BACKGROUND)]) {
    if (BACKGROUND[layer] && !(layer in meta.counts)) continue; // v1/v2
    const arr=packed[layer];
    if (!Array.isArray(arr) || arr.length!==meta.counts[layer]) throw invalid();
    for (let i=0; i<arr.length; i++) {
      if (BACKGROUND[layer]) {
        const [,,name,mode,,attrs]=arr[i];
        if (name || !attrs || Object.keys(attrs).length ||
            (layer==='bgRoads' ? mode!==1 : ![2,3].includes(mode))) throw invalid();
        arr[i]=expandFeature(BACKGROUND[layer],arr[i],meta);
        arr[i].properties.background=true;
      } else arr[i]=expandFeature(layer,arr[i],meta);
      if (i%12000===11999) await new Promise(resolve=>setTimeout(resolve,0));
    }
  }
  return createGeography(packed);
}

// One content-addressed public file. Never cache requests from cases, inputs or search.
async function readFile() {
  const base=import.meta.env?.BASE_URL || '/';
  const url=base+'map/togliatti/'+dataset.file;
  let cache;
  try {
    cache=await globalThis.caches?.open(CACHE);
    const cached=await cache?.match(url);
    if (cached) return await validate(await cached.arrayBuffer());
  } catch { /* Quota, disabled storage or a stale file: fetch the same local resource. */ }
  const response=await fetch(url, { credentials:'omit', mode:'same-origin', referrerPolicy:'no-referrer' });
  if (!response.ok) throw invalid();
  const bytes=await validate(await response.arrayBuffer());
  if (cache) {
    try {
      const usage=await globalThis.navigator?.storage?.estimate?.();
      if (usage && usage.quota-usage.usage > bytes.byteLength + 32*1024*1024) {
        await cache.put(url, new Response(bytes));
        for (const key of await cache.keys()) {
          if (!key.url.endsWith('/'+dataset.file)) await cache.delete(key);
        }
      }
    } catch { /* Optional, public-only cache. The in-memory plan stays usable. */ }
  }
  return bytes;
}

export function loadGeography({signal}={}) {
  if (signal?.aborted) return Promise.reject(signal.reason || new DOMException('Загрузка отменена','AbortError'));
  if (!pending) pending=readFile().then(decodeGeography).catch(error=>{ pending=undefined; throw error; });
  if (!signal) return pending;
  // Detach only this consumer. An outdated query must not cancel another view's plan.
  return new Promise((resolve,reject)=>{
    const cancel=()=>reject(signal.reason || new DOMException('Загрузка отменена','AbortError'));
    signal.addEventListener('abort',cancel,{once:true});
    pending.then(resolve,reject).finally(()=>signal.removeEventListener('abort',cancel));
  });
}

/** Single latest search; await covers the initial lazy load as well as a delayed adapter. */
export function createAddressSearch(loader=loadGeography) {
  let active;
  return {
    cancel() { active?.abort(); },
    async search(text,{limit=10}={}) {
      active?.abort();
      const request=active=new AbortController();
      const {signal}=request;
      const geo=await loader({signal});
      checkAbort(signal);
      const results=await geo.searchAddress(text,{limit,signal});
      checkAbort(signal);
      return results;
    },
  };
}
