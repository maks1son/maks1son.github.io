// Similarity is a sorting hint, not a valuation, a price target, or a correction.
// Core location/area/rooms/material come from the existing analog matcher.
// Unknowns earn no points. No imputed prices, coordinates or floor categories.
const positive = value => Number.isFinite(value) && value > 0;
const sameText = (a,b) => !!a && !!b && String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
const byId = (a,b) => a.id === b.id ? 0 : String(a.id) < String(b.id) ? -1 : 1;
const year = item => {
  const value = Number(item?.yearBuilt || item?.buildYear);
  return Number.isInteger(value) && value>=1600 && value<=2200 ? value : null;
};
function floorBand(item) {
  if (!positive(item.floor) || !positive(item.totalFloors) || item.floor > item.totalFloors) return null;
  return item.floor === 1 ? 'первый' : item.floor === item.totalFloors ? 'последний' : 'средний';
}
function complete(item) {
  return !!(item.address && item.price && item.area && (item.rooms || item.studio)
    && item.floor && item.totalFloors && item.floor <= item.totalFloors && item.wallMaterial);
}
function hardTolerance(filters,subject,at) {
  const maxArea=filters.areaTolerance ? Number(filters.areaTolerance) : null;
  const maxYear=filters.yearTolerance ? Number(filters.yearTolerance) : null;
  const built=year(subject);
  const maxAge=filters.maxAge ? Number(filters.maxAge) : null;
  const oldest = maxAge===null ? '' : Number.isSafeInteger(maxAge) && maxAge>=0 && maxAge<=36500 && Number.isFinite(Date.parse(at)) ? new Date(Date.parse(at)-maxAge*86400000).toISOString().slice(0,10) : 'invalid';
  return (item,observedVia,hasEvidence = !!item.hasScreenshot) => {
    if(filters.completeness && complete(item)!==(filters.completeness==='full')) return 'completeness';
    if(filters.screenshot && hasEvidence!==(filters.screenshot==='yes')) return 'screenshot';
    if(maxAge!==null && (observedVia==='indexed' || !item.observedAt || item.observedAt<oldest || item.observedAt>at)) return 'maxAge';
    if(maxArea!==null && (!subject.area || !item.area || 100*Math.abs(subject.area-item.area) > subject.area*maxArea+1e-8)) return 'areaTolerance';
    if(maxYear!==null && (!built || !item.yearBuilt || Math.abs(built-item.yearBuilt)>maxYear)) return 'yearTolerance';
    return '';
  };
}
function coreSimilarity(match,subject,item) {
  const supported = {
    location: !!(subject.address && item.address),
    area: !!(subject.area && item.area),
    rooms: !!(subject.rooms && item.rooms),
    wall: !!(subject.wallMaterial && item.wallMaterial)
  };
  let score=0;
  for (const {key,points} of match.breakdown) {
    if (supported[key]===true) score+=key==='location' ? Math.round(points*2/3) : points;
  }
  if(subject.studio && item.studio && !supported.rooms) score+=15;
  return {ok: match.isEligible, points: score, blockers: [...match.blockers]};
}
function rate(item,subject,core,duplicate) {
  const reasons = item.reasons, warnings = item.warnings;
  let points = core.points;
  if (Number.isFinite(item.distance)) {
    if (item.distance<=200) points+=10;
    else if (item.distance<=500) points+=8;
    else if (item.distance<=1000) points+=6;
    else if (item.distance<=3000) points+=3;
    if (item.mapLocation?.precision==='manual') reasons.push('точка подтверждена вручную');
  } else warnings.push(item.approximateLocation ? 'привязка приблизительная, расстояние не определено' : 'расстояние неизвестно');
  const band = floorBand(item), subjectBand = floorBand(subject);
  if (band && subjectBand) {
    if (band===subjectBand) {
      points+=5;
      reasons.push(item.floor===subject.floor ? 'тот же этаж' : 'сходное положение этажа: '+band);
    } else warnings.push('этаж: '+band+' вместо '+subjectBand);
    const delta=Math.abs(subject.totalFloors-item.totalFloors);
    if (!delta) {points+=3; reasons.push('та же этажность')}
    else if (delta<=2) points+=2;
    else warnings.push('в доме '+item.totalFloors+' эт. вместо '+subject.totalFloors);
  }
  if (!item.finish) warnings.push('отделка неизвестна');
  else if (sameText(item.finish,subject.finish)) {points+=4;reasons.push('та же отделка')}
  else if (subject.finish) warnings.push('другая отделка');
  if (sameText(item.condition,subject.condition)) {points+=2;reasons.push('то же состояние')}
  const left=year(subject), right=year(item);
  if (!right) warnings.push('год постройки неизвестен');
  else if (left) {
    const difference=Math.abs(left-right);
    if (difference<=5) {points+=4; reasons.push(left===right ? 'тот же год постройки' : 'близкий год постройки: '+right)}
    else if (difference<=15) {points+=2; reasons.push('год постройки: '+right)}
    else warnings.push('год постройки: '+right+' вместо '+left);
  }
  if (subject.series) {
    if (!item.series) warnings.push('серия дома не указана');
    else if (sameText(item.series,subject.series)) {points+=2; reasons.push('та же серия дома')}
    else warnings.push('другая серия дома');
  }
  if (item.ageDays!=null && item.ageDays>=0) points+=item.ageDays<=30?3:item.ageDays<=90?2:0;
  if (complete(item)) points+=2;
  else warnings.push('не заполнены основные характеристики');
  for (const blocker of core.blockers) warnings.unshift(blocker);
  if (duplicate) warnings.unshift('в выборке есть другая запись с тем же ID источника');
  if (item.observedVia==='indexed') warnings.unshift('дату фиксации заменяет дата добавления');
  item.similarity=points;
  item.eligible = core.ok && !duplicate && !item.future && complete(item) && positive(subject.area)
    && item.distance!=null && item.ageDays!=null && item.ageDays>=0 && item.ageDays<=90
    && item.observedVia!=='indexed' && points>=65;
}
function recommend(rows) {
  const groups = new Set();
  for (const row of rows) {
    const key=row.relationId || row.id;
    row.recommended=!!(row.eligible && !groups.has(key) && groups.size<5);
    if(row.recommended) groups.add(key);
  }
}
function compareRank(a,b) {
  return Number(b.eligible)-Number(a.eligible) || b.similarity-a.similarity ||
    (a.distance??Infinity)-(b.distance??Infinity) || (a.date===b.date ? byId(a,b) : a.date>b.date ? -1 : 1);
}
function priceHistory(items) {
  // A merged card may contain different offers with independent asking prices.
  const previous = new Map();
  return [...items].sort((a,b)=>a.date===b.date?0:a.date<b.date?-1:1).map(row=>{
    const key=row.sourceListingId || row.sourceKey || row.id;
    const before=previous.get(key);
    const canCompare = row.date && before?.date && positive(row.price) && positive(before.price);
    const delta = canCompare ? Math.round((row.price-before.price)*100)/100 : null;
    if(row.date && positive(row.price)) previous.set(key,row);
    return {...row,previousPrice:canCompare?before.price:null,delta,deltaPct:canCompare?delta/before.price*100:null};
  });
}
export { byId, year, complete, hardTolerance, coreSimilarity, rate, recommend, compareRank, priceHistory };
