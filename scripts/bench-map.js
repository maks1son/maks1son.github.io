// Browser-only entry for bench-map.py; deliberately not part of the application bundle.
import { createMap } from '../src/map/controller.js';
import { createRenderer } from '../src/map/renderer.js';
import { makeLocation } from '../src/map/location.js';
import { buildPoints } from '../src/map/points.js';
import { loadGeography } from '../src/map/gis.js';

const frame = () => new Promise(requestAnimationFrame);
const paint = async () => { await frame(); await frame(); };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const round = value => Math.round(value * 10) / 10;
const host = document.querySelector('#fixture');

function stats(values) {
  const x = values.slice().sort((a,b) => a-b);
  if (!x.length) throw Error('No samples');
  const at = p => round(x[Math.ceil(x.length * p) - 1]);
  return { samples:x.length, p50:at(.5), p95:at(.95), max:at(1) };
}

function fixture(geo, n) {
  // Synthetic offers only. Reproducible placement over public building positions,
  // no saved cases, real listings, import or storage writes.
  let seed = 8723;
  const rows = Array.from({length:n}, (_, i) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const pos = geo.addresses[seed % geo.addresses.length].geometry.coordinates;
    const address = 'Тольятти, макет ' + (i + 1);
    return { id:'test-' + i, address, area:40 + i % 45, price:3800000 + (i % 814) * 9500,
      mapLocation:makeLocation(address, pos), selected:false };
  });
  return [{id:'test-case', objectData:rows[0], analogs:rows.slice(1)}];
}

let renderer, log, points, error;
async function selection(n) {
  const geo = await loadGeography();
  const cases = fixture(geo, n);
  const started = performance.now();
  const ui = createMap(host, { cases, mode:'city' }, {});
  try {
    while (!host.querySelector('canvas.pm-surface') || !host.querySelector('.pm-loading').hidden) {
      if (performance.now() - started > 20000 || host.querySelector('.pm-retry')) throw Error('Map unavailable');
      await frame();
    }
    await paint();
    const ready = performance.now() - started;
    const original = host.querySelector('canvas.pm-surface');
    const list = host.querySelector('[data-pm-action="list"]');
    if (!list.getAttribute('aria-label').endsWith(': ' + n)) throw Error('Wrong point count');
    const sync = [], visible = [];
    for (let i=0; i<8; i++) {
      list.click();
      await paint();
      const entry = host.querySelectorAll('.pm-list [data-map-point]')[(i*13)%49];
      const id = entry.dataset.mapPoint;
      const t = performance.now();
      entry.click();
      sync.push(performance.now()-t);
      await paint();
      visible.push(performance.now()-t);
      if (host.querySelector('canvas.pm-surface') !== original) throw Error('Map remounted');
      if (host.querySelector('.pm-details [data-map-point]')?.dataset.mapPoint !== id) {
        throw Error('Wrong selection');
      }
      await wait(800); // Stopovers, not a series of interrupted transitions.
    }
    return { readyMs:round(ready), handlerMs:stats(sync), selectionMs:stats(visible) };
  } finally {
    ui.destroy();
    points = buildPoints({ cases, geo });
    if (points.length !== n || !points.every(p=>p.coordinates)) throw Error('Unlocated synthetic point');
  }
}

async function prepare(pitch) {
  const geo = await loadGeography();
  error = null;
  const surface = document.createElement('div');
  surface.className = 'pm-viewport';
  surface.style.cssText = 'width:100%;height:100%;position:relative';
  host.replaceChildren(surface);
  const camera = pitch ? { center:[49.274,53.536], zoom:16.8, pitch:54, bearing:12 }
    : { center:[49.379,53.518], zoom:11.5, pitch:0, bearing:0 };
  renderer = createRenderer(surface, {
    geo, camera,
    emit(type, text) { if (type === 'fallback') error = text; },
    onFrame({drawMs,moving}) {
      if (log && moving) log.push({t:performance.now(), drawMs});
    },
  });
  renderer.update({mode:'city', points});
  await paint();
  if (error || renderer.getCamera().pitch !== camera.pitch) throw Error(error || 'No requested projection');
}

async function pan(wide = false) {
  // Use the active mouse pointer held by Playwright. Dispatch a real renderer
  // pointermove on every rAF, counting completed moving draws, not timer ticks.
  const canvas = host.querySelector('canvas.pm-surface');
  const box = canvas.parentElement.getBoundingClientRect();
  if (canvas.dataset.drag !== 'pan') throw Error('Pointer not down');
  const before = renderer.getCamera().center;
  const start = performance.now();
  log = null;
  while (true) {
    await frame();
    const t = performance.now() - start;
    if (t >= 3400) break;
    if (!log && t >= 400) log = [];
    const angle = 2 * Math.PI * t / 2100;
    canvas.dispatchEvent(new PointerEvent('pointermove', {
      pointerType:'mouse', pointerId:1, buttons:1, bubbles:true,
      clientX:box.left + box.width/2 + Math.sin(angle)*(wide ? 365 : 130),
      clientY:box.top + box.height/2 + (wide ? Math.sin(angle)*206 : Math.cos(angle)*80),
    }));
  }
  const frames = log;
  log = null;
  const after = renderer.getCamera().center;
  if (error || frames.length < 2 || String(before) === String(after)) throw Error(error || 'No motion');
  const elapsed = frames.at(-1).t - frames[0].t;
  return { fps:round((frames.length-1) * 1000 / elapsed),
    intervalMs:stats(frames.slice(1).map((f,i)=>f.t - frames[i].t)),
    drawMs:stats(frames.map(f=>f.drawMs)) };
}

async function finish() {
  await paint();
  renderer.destroy();
  renderer = null;
  host.replaceChildren();
}

async function idle() {
  const ticks = [], since = performance.now();
  do {
    await frame();
    ticks.push(performance.now());
  } while (ticks.length < 3 || ticks.at(-1) - since < 1500);
  return round(1000 * (ticks.length - 1) / (ticks.at(-1) - ticks[0]));
}

async function interrupt() {
  const canvas = host.querySelector('canvas.pm-surface');
  const box = canvas.parentElement.getBoundingClientRect();
  const from = renderer.getCamera();
  renderer.setCamera({pitch:0, bearing:0, zoom:12});
  // Advance into the flight: a wheel event before its first frame isn't proof
  // that an already moving camera can be interrupted.
  const started = performance.now();
  do { await frame(); } while (renderer.getCamera().pitch >= from.pitch - .1 && performance.now()-started < 500);
  const progress = renderer.getCamera();
  canvas.dispatchEvent(new WheelEvent('wheel', {
    deltaY:-120, clientX:box.left + box.width/2, clientY:box.top + box.height/2, cancelable:true, bubbles:true,
  }));
  await wait(850);
  const stopped = renderer.getCamera();
  if (progress.pitch <= 0 || progress.pitch === from.pitch || stopped.pitch !== progress.pitch || stopped.zoom <= progress.zoom) {
    throw Error('Wheel did not cancel camera transition');
  }
  return { before:round(from.pitch), interrupted:round(progress.pitch), after:round(stopped.pitch) };
}

async function immediate() {
  renderer.setCamera({ pitch:0, bearing:0, zoom:12 });
  const result = renderer.getCamera();
  if (result.pitch || result.zoom !== 12 || result.bearing) throw Error('Reduced motion did not snap');
}

async function embed(mode) {
  const geo = await loadGeography();
  const cases = fixture(geo, 10);
  host.style.overflowY = 'auto';
  host.innerHTML = '<div><button data-map-mode aria-pressed="true">Карта</button></div>' +
    '<div class="pm-workspace"><div data-map-root></div></div><div style="height:150vh"></div>';
  host.querySelector('.pm-workspace').dataset.mode = mode;
  createMap(host.querySelector('[data-map-root]'), { cases, activeCase:cases[0], mode }, {});
}

window.bench = { selection, prepare, pan, finish, idle, interrupt, immediate, embed };
