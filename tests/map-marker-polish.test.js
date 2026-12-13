import test from 'node:test';
import assert from 'node:assert/strict';
import { createAnnotations, groupEntries, markerEntries, markerText } from '../src/map/renderer-annotations.js';
import { createDensityGrid } from '../src/map/analytics-density.js';
import { makeProjection } from '../src/map/renderer-geometry.js';
import { defaultFilters, filterPoints, summarize } from '../src/map/analytics-data.js';

const center = [49.4259,53.5156];
const pose = { center, zoom:18, pitch:32, bearing:13 };
const subject = { id:'home', kind:'subject', current:true, coordinates:center };
const offer = (n, patch = {}) => ({
  id:'a'+n, number:n, current:true, selected:true, kind:'analog', coordinates:center,
  priceKind:'offer', area:50, price:6_000_000, adjustedPerSqm:97_000, ...patch,
});
const theme = { factor:1.1, font:'sans-serif', action:'#245fea', card:'#fff', accent:'#2058d5' };

// Record the real label and hit-test calls, with width dependent on the active
// font. The renderer must measure again when the user's text setting changes.
function canvas() {
  const tags = [], words = [];
  const ctx = new Proxy({
    roundRect(x,y,w,h) { if (h >= 36) tags.push({x,y,w,h}); },
    measureText(text) { return {width:String(text).length*parseInt(this.font.split(' ')[1])*.56}; },
    fillText(text,x,y) { words.push({text,x,y,font:this.font}); },
  },{ get:(obj,key) => obj[key] ?? (()=>{}) });
  return {ctx,tags,words};
}

test('Ценники: та же цена, что в медиане; без подмен, повторов и устаревшей выборки', () => {
  const current = offer(1,{ perSqm:1, listingId:'first' });
  const excluded = offer(2,{ price:4_000_000, selected:false });
  const valuation = { id:'v', kind:'valuation', priceKind:'valuation', area:50, price:7_000_000, coordinates:center };
  const points = [subject,current,offer(7,{ current:false, listingId:'first' }),excluded,valuation,
    offer(9,{ coordinates:null }),offer(10,{ area:null })];
  const before = structuredClone(points);
  assert.equal(markerText(current), '120 000 ₽/м²');
  assert.equal(markerText(current,'valuation'), '');
  assert.equal(markerText(valuation,'offer'), 'Оценка');
  assert.equal(markerText(excluded,'adjusted'), '');
  assert.equal(markerText(points.at(-1)), '');
  assert.equal(summarize(points,'offer').median,100_000);
  assert.equal(summarize(points,'adjusted').median,97_000);
  assert.equal(summarize(points,'valuation').median,140_000);
  assert.equal(summarize(filterPoints(points,{minPrice:800_000})).count,0);
  assert.equal(summarize(filterPoints(points,defaultFilters())).count,2);
  assert.deepEqual(points,before);
});

test('Ценник: единицы видны в сводке или на самой метке, подсказка остаётся полной', () => {
  const scene = createAnnotations({query:()=>[]});
  const p = makeProjection(pose,700,400);
  const points = [offer(5,{address:'Тестовая, 7'})];
  const widths = [];
  for (const [priceContext,factor] of [[true,1.1],[false,1.1],[false,1.5]]) {
    const {ctx,tags,words} = canvas();
    scene.draw(ctx,p,{points,priceContext,priceMode:'offer'}, {...theme,factor},[]);
    const price = words.find(w=>w.text.includes('120'));
    assert.equal(price.text, priceContext ? '120 000' : '120 000 ₽/м²');
    assert.equal(price.font, '650 ' + (factor===1.1 ? 17 : 23) + 'px sans-serif');
    const hit = scene.hit([price.x,price.y]);
    assert.match(hit.title,/Цена предложения: 120 000 ₽\/м²/u);
    assert.equal(hit.data,'a5');
    assert.ok(2*hit.hh>=44);
    widths.push(tags[0].w);
  }
  assert.ok(widths[0]<widths[1] && widths[1]<widths[2]);
  scene.draw(canvas().ctx,p,{points:[]},theme,[]);
  assert.equal(scene.hit(p.project(center)),undefined);
  scene.destroy();
});

test('Адрес в поиске: номер только у подтверждённого здания и только один раз', () => {
  const scene = createAnnotations({query:()=>[]});
  const p = makeProjection(pose,700,400);
  const feature = {id:'w42',properties:{street:'Тестовая',number:'42'}};
  const items = [{x:p.x0,y:p.y0,house:true,buildingId:'w42',focused:true,name:'42'}];
  const {ctx,words} = canvas();
  scene.draw(ctx,p,{points:[],searchPoint:center,searchBuilding:feature},theme,items);
  assert.equal(words.length,1);
  assert.equal(words[0].text,'42');
  const hit = scene.hit([words[0].x,words[0].y]);
  assert.equal(hit.event,'building');
  assert.equal(hit.data,feature);
  const unconfirmed = canvas();
  scene.draw(unconfirmed.ctx,p,{points:[],searchPoint:center},theme,[]);
  assert.equal(unconfirmed.words.length,0);
  assert.equal(scene.hit([words[0].x,words[0].y]),undefined);
  scene.destroy();
});

test('Группа: отдельный объект, номер активной квартиры и общий клик по двум предложениям', () => {
  const p = makeProjection(pose,390,680);
  p.screen = {left:16,top:111,right:296,bottom:548};
  const points = [subject,offer(17),offer(23)];
  const scene = createAnnotations({query:()=>[]});
  const {ctx,tags,words} = canvas();
  scene.draw(ctx,p,{points,selectedId:'a17',priceContext:true},theme,[]);
  assert.equal(tags.length,2);
  assert.equal(words[0].text,'Объект');
  assert.ok(words.some(w=>w.text==='17'));
  const count = words.find(w=>w.text==='2');
  const hit = scene.hit([count.x,count.y]);
  assert.equal(hit.event,'cluster');
  assert.deepEqual(hit.data,['a17','a23']);
  assert.match(hit.title,/Аналог № 17/u);
  assert.equal(scene.hit([words[0].x,words[0].y]).data,'home');
  scene.destroy();
});

test('Плотная застройка: нет потерь ID, перехлёстов и ценников на панелях', () => {
  const p = makeProjection(pose,975,926);
  p.screen={left:385,top:82,right:897,bottom:799};
  const points = [subject,...Array.from({length:1000},(_,i)=>offer(i+1,{
    coordinates:p.unproject([25+(i*19)%920,14+(i*73)%888]),
  }))];
  const entries = markerEntries(points);
  const ids = q => groupEntries(entries,q,'a9',1.5).map(g=>g.list.join(','));
  const groups = groupEntries(entries,p,'a9',1.5);
  assert.equal(groups[0].entry.point.id,'a9');
  assert.equal(groups[1].entry.point.id,'home');
  assert.equal(new Set(groups.flatMap(g=>g.list)).size,points.length);
  assert.ok(groups.length<points.length/4);
  const shifted = makeProjection({...pose,center:p.unproject([490.5,460])},975,926);
  assert.deepEqual(ids(p),ids(shifted));
  const scene = createAnnotations({query:()=>[]});
  const {ctx,tags} = canvas();
  scene.draw(ctx,p,{points,selectedId:'a9',priceContext:true},{...theme,factor:1.5},[]);
  assert.ok(tags.length>5);
  for (const [i,a] of tags.entries()) {
    assert.ok(a.x>=p.screen.left && a.y>=p.screen.top);
    assert.ok(a.x+a.w<=p.screen.right && a.y+a.h<=p.screen.bottom);
    assert.ok(scene.hit([a.x+a.w/2,a.y+a.h/2]));
    for (const b of tags.slice(i+1)) {
      assert.ok(a.x+a.w<=b.x || b.x+b.w<=a.x || a.y+a.h<=b.y || b.y+b.h<=a.y);
    }
  }
  scene.destroy();
});

test('Плотность: равные веса, видимая подложка и очистка без остаточного пятна', () => {
  const p = {width:89,height:65,xy:(x,y)=>[x,y]};
  const g = createDensityGrid(p.width,p.height);
  const pixels = new Uint8ClampedArray(g.cols*g.rows*4);
  const pos = [42,30], middle = 4*(7*g.cols+10);
  g.paint(p,[pos],false,pixels);
  assert.deepEqual([...pixels.slice(middle,middle+4)],[37,99,235,82]);
  assert.equal(pixels[3],0);
  g.paint(p,[pos,pos],true,pixels);
  assert.deepEqual([...pixels.slice(middle,middle+4)],[145,186,255,137]);
  g.paint(p,Array(100).fill(pos),false,pixels);
  assert.ok(pixels[middle+3]<180);
  g.paint(p,[],false,pixels);
  assert.ok(!pixels.some((v,i)=>i%4===3 && v));
});

test('Узкий общий вид с крупным шрифтом: объект не заслоняет соседнюю группу квартир', () => {
  const p = makeProjection({...pose,zoom:10.74,pitch:0,bearing:0},362,581);
  p.screen={left:12,right:296,top:116,bottom:407};
  const pair = {coordinates:p.unproject([105,208])};
  const points = [{...subject,coordinates:p.unproject([72,227])},offer(1,pair),offer(2,pair),
    offer(3,{coordinates:p.unproject([236,315])})];
  const scene = createAnnotations({query:()=>[]});
  const {ctx,words} = canvas();
  scene.draw(ctx,p,{points,priceContext:true,selectedId:subject.id},{...theme,factor:1.5},[]);
  const group = words.find(w=>w.text==='2');
  assert.ok(group);
  assert.deepEqual(scene.hit([group.x,group.y]).data,['a1','a2']);
  assert.ok(words.some(w=>w.text==='Объект'));
  assert.ok(words.some(w=>w.text==='120 000'));
  scene.destroy();
});

test('Окружение: школа видна целиком, не за кнопками масштаба и не под атрибуцией', () => {
  const p = makeProjection(pose,950,740);
  p.screen = {left:90, top:118, right:800, bottom:605};
  const poi = (name,x,y) => ({
    geometry:{type:'Point',coordinates:p.unproject([x,y])}, properties:{kind:'school',name},
  });
  const scene = createAnnotations({query:()=>[
    poi('Школа №44',400,240), poi('У края',270,585), poi('Под плюсиком',830,365),
    poi('Под атрибуцией',440,680), poi('Под поиском',235,85), poi('Очень длинное название справа',775,458),
  ]});
  const {ctx,words} = canvas();
  scene.draw(ctx,p,{points:[],layers:['school']},theme,[]);
  assert.deepEqual(words.map(w=>w.text),['Школа №44','У края']);
  assert.ok(words[1].y < 585, 'Подпись у нижней границы должна быть над значком');
  assert.equal(scene.hit([400,240]).title,'Школа №44');
  // A name that is too long to draw must still be readable on the icon.
  assert.equal(scene.hit([775,458]).title,'Очень длинное название справа');
  assert.equal(scene.hit([830,365]),undefined);
  assert.equal(scene.hit([440,680]),undefined);
  scene.destroy();
});
