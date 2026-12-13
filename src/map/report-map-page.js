// Печатный план: те же WGS84 → Web Mercator, геоданные и 2D-сцена, что в карте.
// Фиксированный размер не зависит от окна, DPR, тёмной темы и размера интерфейса.
import { cameraState, fitCamera, isPosition, makeProjection, scaleBar } from './renderer-geometry.js';
import { createScene, mapTheme } from './renderer-scene.js';

export const SHEET = Object.freeze({ width: 768, height: 432, plan: 360, density: 3 });
const {width: W, height: H, plan: P, density: D} = SHEET;
const font = '"Golos Text Variable", Arial, sans-serif';
const ink = '#161616';

export function reportPoints(geo, subject, points, onlySelected = false) {
  const valid = p => isPosition(p.coordinates) && (p.precision === 'house' ||
    p.precision === 'manual' && p.confirmed) && Boolean(geo.districtAt(p.coordinates));
  if (subject?.kind !== 'subject' || !valid(subject)) throw new Error('Сначала уточните положение объекта на карте Тольятти.');
  const visible = [subject], missing = [];
  for (const point of points) {
    if (point.kind !== 'analog' || !point.current || point.caseId !== subject.caseId ||
        !Number.isInteger(point.number) || point.number <= 0 || (onlySelected && !point.selected)) continue;
    if (valid(point)) visible.push(point);
    else missing.push(point.number);
  }
  return { visible, missing };
}

export function printCamera(camera, points, mode = 'fit') {
  const position = cameraState({ ...camera, bearing: 0, pitch: 0 });
  if (mode === 'current') return position;
  if (mode === 'object') return { ...position, center: points[0].coordinates.slice(), zoom: 17 };
  return fitCamera(position, points.map(p => p.coordinates), W, P, { padding: 46, maxZoom: 17 });
}

// Фактическое положение при совпадении не меняется: перемещается только номер
// на выноске. Диаметр подбирается для нескольких цифр, номера берутся из таблицы.
export function planSymbols(points, projection) {
  const symbols = [], outside = [], crowded = [];
  const anchors = points.map(point => {
    const [x,y] = projection.project(point.coordinates);
    const label = point.kind === 'subject' ? 'О' : String(point.number);
    return { point, label, r: Math.max(14, 6 + 5.2 * label.length), x, y };
  });
  for (const a of anchors) {
    const {x,y,r} = a;
    if (!(x >= 4 && x <= W-4 && y >= 4 && y <= P-4)) { outside.push(a.point); continue; }
    const available = (u,v) => u >= r+4 && u <= W-r-4 && v >= r+4 && v <= P-r-4 &&
      symbols.every(s => Math.hypot(s.u-u, s.v-v) >= r+s.r+5) &&
      anchors.every(b => b === a || Math.hypot(u-b.x, v-b.y) >= r+4);
    let pos;
    if (available(x,y)) pos = [x,y];
    for (let distance = 31; !pos && distance < 170; distance += 36) {
      // Самый близкий свободный сектор; верх, справа, слева, низ.
      const sectors = 8 * Math.floor((distance + 5)/36);
      for (let j = 0; j < sectors; ++j) {
        const angle = (((j % 2 ? -1 : 1) * Math.ceil(j/2)) / sectors - .25) * 2 * Math.PI;
        const u = x + Math.cos(angle)*distance, v = y + Math.sin(angle)*distance;
        if (available(u,v)) { pos = [u,v]; break; }
      }
    }
    if (!pos) { crowded.push(a.point); continue; }
    symbols.push({ ...a, u:pos[0], v:pos[1] });
  }
  return { symbols, outside, crowded };
}

function symbolPath(ctx, x, y, radius, subject) {
  ctx.beginPath();
  if (subject) {
    ctx.moveTo(x, y-radius-2); ctx.lineTo(x+radius+2, y);
    ctx.lineTo(x, y+radius+2); ctx.lineTo(x-radius-2, y); ctx.closePath();
  } else ctx.arc(x, y, radius, 0, 2*Math.PI);
}

function drawSymbol(ctx, x, y, radius, label, subject, selected) {
  ctx.save();
  ctx.lineJoin = 'round';
  symbolPath(ctx, x, y, radius, subject);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.stroke();
  ctx.fillStyle = subject ? ink : '#fff'; ctx.fill();
  if (!subject && !selected) ctx.setLineDash([4,3]);
  ctx.strokeStyle = ink; ctx.lineWidth = 2.25; ctx.stroke();
  ctx.fillStyle = subject ? '#fff' : ink;
  ctx.font = '720 ' + (radius < 14 ? 14 : 16) + 'px ' + font;
  ctx.fillText(label, x, y + .5);
  ctx.restore();
}

function drawSymbols(ctx, symbols) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const {x,y,u,v} of symbols) {
    if (x === u && y === v) continue;
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(u,v);
    ctx.lineWidth = 3.8; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 3.25, 0, Math.PI*2);
    ctx.fillStyle = ink; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  for (const {u,v,r,label,point} of symbols) {
    drawSymbol(ctx,u,v,r,label,point.kind === 'subject',point.selected);
  }
  ctx.restore();
}

function drawLabels(ctx, p, features, symbols) {
  const boxes = symbols.map(({x,y,u,v,r}) =>
    [Math.min(x,u)-r-5, Math.min(y,v)-r-5, Math.max(x,u)+r+5, Math.max(y,v)+r+5]);
  const seen = new Set();
  ctx.save();
  ctx.lineWidth = 3.7; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#fff';
  for (const item of features) {
    if (!item.name || (!item.house && seen.has(item.name))) continue;
    const [x,y] = p.xy(item.x, item.y);
    if (x < 0 || y < 0 || x > W || y > P) continue;
    let a = item.dir ? Math.atan2(item.dir[1], item.dir[0]) : 0;
    if (a > Math.PI/2) a -= Math.PI;
    if (a < -Math.PI/2) a += Math.PI;
    const size = item.house ? 12 : Math.max(13,item.size);
    ctx.font = (item.weight || 550) + ' ' + size + 'px ' + font;
    const w = ctx.measureText(item.name).width / 2 + 3;
    const h = size / 2 + 3;
    const dx = Math.abs(Math.cos(a))*w + Math.abs(Math.sin(a))*h;
    const dy = Math.abs(Math.cos(a))*h + Math.abs(Math.sin(a))*w;
    if (x-dx < 3 || y-dy < 3 || x+dx > W-3 || y+dy > P-3 ||
        boxes.some(([l,t,r,b]) => x-dx < r && x+dx > l && y-dy < b && y+dy > t)) continue;
    boxes.push([x-dx, y-dy, x+dx, y+dy]);
    seen.add(item.name);
    ctx.save(); ctx.translate(x,y); ctx.rotate(a);
    ctx.fillStyle = item.house ? '#454545' : '#303030';
    ctx.strokeText(item.name,0,0); ctx.fillText(item.name,0,0);
    ctx.restore();
  }
  ctx.restore();
}

function drawLegend(ctx, p, geo, symbols, date) {
  ctx.save();
  ctx.fillStyle = '#fff'; ctx.fillRect(0,P,W,H-P);
  ctx.fillStyle = '#9b9b9b'; ctx.fillRect(0,P,W,.8);
  const mid = P+23;
  const analogs = symbols.filter(s => s.point.kind === 'analog');
  const included = analogs.find(s => s.point.selected);
  const excluded = analogs.find(s => !s.point.selected);
  ctx.font = '560 15px ' + font;
  let left = 24;
  for (const [s,caption,subject] of [[symbols.find(s=>s.point.kind === 'subject'), 'Объект оценки', true],
    [included, 'Аналог в расчёте', false], [excluded, 'Не в расчёте', false]]) {
    if (!s) continue;
    ctx.textAlign = 'center';
    // Иконка в легенде описывает тип знака, а не перенумеровывает точки.
    const label = subject ? 'О' : s.label.length > 2 ? '№' : s.label;
    drawSymbol(ctx, left, mid, label.length === 2 ? 13 : 10.5, label, subject, s.point.selected);
    ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.fillText(caption, left + 18, mid);
    left += 53 + ctx.measureText(caption).width;
  }
  // Длина отрезка в метрах на широте центра плана, не метры проекции.
  const scale = scaleBar(p.mpp, 112);
  ctx.textAlign = 'center'; ctx.fillStyle = ink;
  const barX = W - 131 - scale.pixels/2;
  ctx.fillText(scale.label, barX+scale.pixels/2, mid-5);
  ctx.fillRect(barX,mid+7,scale.pixels,2.1);
  for (const x of [barX,barX+scale.pixels]) ctx.fillRect(x-1,mid+1,2,8);
  ctx.beginPath(); ctx.moveTo(W-48,mid-13); ctx.lineTo(W-40,mid+10);
  ctx.lineTo(W-48,mid+6); ctx.lineTo(W-56,mid+10); ctx.closePath(); ctx.fill();
  ctx.font = '700 16px ' + font; ctx.fillText('С',W-28,mid);
  ctx.textAlign = 'left'; ctx.fillStyle = '#393939'; ctx.font = '480 12.5px ' + font;
  const meta = geo.meta;
  const data = String(meta.date || '').split('-').reverse().join('.');
  ctx.fillText(meta.attribution+' · '+meta.url.replace(/^https?:\/\/(?:www\.)?/,'')+' · '+meta.license+
    (data ? ' · данные '+data : ''), 12, H-15, W-200);
  ctx.textAlign = 'right'; ctx.fillText('Снимок ' + date, W-13, H-15);
  ctx.restore();
}

// Проверяем саму подложку, а не белый лист с одними условными знаками.
// Выборка перед сохранением также выявляет перекрытие доступа к пикселям (CORS).
export function checkBase(canvas) {
  const probe = document.createElement('canvas');
  probe.width = 192; probe.height = 90;
  const ctx = probe.getContext('2d',{ willReadFrequently:true });
  if (!ctx) throw new Error('Браузер не смог открыть полотно для печати.');
  ctx.drawImage(canvas,0,0,W*D,P*D,0,0,probe.width,probe.height);
  const rgba = ctx.getImageData(0,0,probe.width,probe.height).data;
  let min = 255, max = 0, inkCount = 0;
  for (let i=0; i<rgba.length; i+=4) {
    const value = rgba[i];
    min = Math.min(min, value); max = Math.max(max, value);
    if (value < 240 && rgba[i+3] > 0) inkCount++;
  }
  return max-min >= 7 && inkCount > 10;
}

export function createPrintPage(canvas, geo) {
  canvas.width = W*D; canvas.height = H*D;
  const ctx = canvas.getContext('2d',{alpha:false});
  if (!ctx) throw new Error('Браузер не поддерживает полотно для печати.');
  const scene = createScene(geo);
  // Независимая от темы печать: даже два соседних серых пятна имеют различимые границы.
  const theme = {
    ...mapTheme(canvas,false), print:true, factor:1, font, ground:'#fafafa', residential:'#f4f4f4', block:'#f5f5f5',
    industrial:'#eeeeee', forest:'#d9d9d9', park:'#dfdfdf', water:'#c4c4c4', waterEdge:'#888888',
    way:'#ffffff', major:'#ffffff', casing:'#b4b4b4', arterial:'#999999', track:'#cdcdcd',
    drive:'#ffffff', driveEdge:'#b4b4b4', trackEdge:'#bbbbbb',
    railway:'#898989', district:'#777777', exterior:'rgba(255,255,255,.45)',
    footprint:'#c6c6c6', roofEdge:'#9c9c9c', roof:'#e4e4e4', shadow:'transparent',
  };
  return {
    render(camera, points, date) {
      const projection = makeProjection({ ...camera, pitch:0, bearing:0 }, W, P);
      const layout = planSymbols(points, projection);
      ctx.setTransform(D,0,0,D,0,0);
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      ctx.save();
      ctx.beginPath(); ctx.rect(0,0,W,P); ctx.clip();
      ctx.fillStyle = theme.ground; ctx.fillRect(0,0,W,P);
      const labels = scene.draw(ctx,projection,{layers:[],heatmap:'off', print:true, knownHeightsOnly:true},theme,false,D);
      ctx.restore();
      const populated = checkBase(canvas);
      drawLabels(ctx,projection,labels,layout.symbols);
      drawSymbols(ctx,layout.symbols);
      drawLegend(ctx,projection,geo,layout.symbols,date);
      return { ...layout, populated };
    },
    destroy() { scene.destroy(); canvas.width = 1; canvas.height = 1; },
  };
}
