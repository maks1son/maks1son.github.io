import {
  accepted, characteristic, literal, number, percent, sharesText, stepExplanation, variationText, weightText
} from './export-data.js';

// Same print-root, page size and photo pipeline as the rest of the report.
// Columns stay fixed in number: a long list of analogues grows down, not sideways.
export function printCalculation(view, escape) {
  const {subject, rows, result:r, factors, shares, sources} = view;
  const e = v => escape(literal(v));
  const p = (value,kind='') => value ? '<p class="'+kind+'">'+e(value)+'</p>' : '';
  const h = value => '<h3>'+e(value)+'</h3>';
  const section = (title,content) => '<section><h2>'+e(title)+'</h2>'+content+'</section>';
  const table = (columns, data, numeric=[]) => '<table class="print-table"><thead><tr>'+
    columns.map(label=>'<th>'+e(label)+'</th>').join('')+'</tr></thead><tbody>'+
    data.map(row=>'<tr>'+row.map((v,i)=>'<td'+(numeric.includes(i)?' class="num"':'')+'>'+e(v)+'</td>').join('')+'</tr>').join('')+
    '</tbody></table>';
  const lead = '<style>.print-calc17 .decision{white-space:pre-wrap;overflow-wrap:anywhere;}</style><style media="print">'+
    '.print-calc17{overflow-wrap:anywhere;word-break:normal;color:#101828;background:#fff;}'+
    '.print-calc17 h3{font-size:10.5pt;margin:11pt 0 4pt;break-after:avoid;}'+
    '.print-calc17 p{margin:3pt 0 5pt;orphans:3;widows:3;}'+
    '.print-calc17 .print-table{font-size:8.8pt;}'+
    '.print-calc17 .print-table .num{font-variant-numeric:tabular-nums;white-space:nowrap;overflow-wrap:normal;}'+
    '.print-calc17 .print-table th{color:#1c3559;background:#f1f5f9;}'+
    '.print-calc17 .decision{font-size:9.2pt;break-inside:avoid;}'+
    '.print-calc17 .print-table thead{break-after:avoid;}'+
    '.print-calc17 .print-table tbody tr:first-child{break-after:avoid;}'+
    '.print-calc17 .print-table tbody tr:nth-last-child(2){break-after:avoid;}'+
    '.print-calc17 .print-table th,.print-calc17 .print-table td{padding:3px 4px;}'+
    '.print-calc17 .print-table tbody tr td{line-height:1.3;}'+
    '.print-calc17 .entry,.print-calc17 .shares-detail{break-inside:avoid;}'+
    '.print-calc17 .case-material{break-inside:avoid;break-before:page;}'+
    '.print-calc17 .case-material img{max-height:216mm;width:100%;object-fit:contain;}'+
    '</style>';
  const offers = [
    p(view.context),
    subject.calc17.scenarioReason && p('Основание выбора варианта: '+literal(subject.calc17.scenarioReason)),
    rows.length && table(['№','Адрес и источник','Площадь, м²','Цена, ₽','Цена, ₽/м²','После поправок, ₽/м²'],
      rows.map(a=>[a.documentOrdinal,[a.address,a.source,a.url].map(v=>literal(v,'')).filter(Boolean).join(' · '),
        a.area,number(+a.price,2),number(a.rawPricePerSqm,4),number(a.finalAdjustedPrice)]),[0,2,3,4,5]),
    !factors.some(f=>f.id==='f07') && p('Условия продажи. Объект: '+characteristic(subject,null,'f07')+'. '+
      rows.map(a=>'Аналог №'+a.documentOrdinal+': '+characteristic(subject,a,'f07')).join('; ')+'. Отдельная поправка не назначена.'),
    !r.complete && p('Незавершённый расчёт. '+view.issues.join(' ')),
    (view.warnings || []).map(w=>p('Для проверки: '+w,'print-note')).join('')
  ].filter(Boolean).join('');
  const steps = [
    factors.length ? p('P — цена до шага; B — база шага или общей группы. К P прибавляется результат формулы на базе B за вычетом B. Цены в рублях за м². Промежуточные значения показаны до шести знаков, в расчёте не округляются.') :
      p('Для выборки не назначены корректировки.'),
    ...factors.map(f=>h(f.order+'. '+f.label+'. Объект: '+f.object)+
      (f.entries.length ? table(['Аналог','Характеристика','Принято','До, P','База, B','Изменение','После'],
        f.entries.map(({row,step:s,analog})=>[row.documentOrdinal,analog,accepted(s),
          number(s.before,6),number(s.base,6),number(s.delta,6),number(s.after,6)]),[0,3,4,5,6]) : '')+
      f.entries.map(entry=>p(entry.who+'. '+stepExplanation(entry),'decision')).join(''))
  ].join('');
  const agreement = [
    p(weightText(r)),
    rows.length && table(['Аналог','Поправок','Изменение, ₽/м²','Сумма модулей, ₽/м²','Цена, ₽/м²','Вес','Вклад, ₽/м²'],
      rows.map(a=>[a.documentOrdinal,number(a.correctionsCount),number(a.netAdjustment,4),number(a.grossAdjustment,4),
        number(a.finalAdjustedPrice),number(a.weight,8),number(Number.isFinite(a.weight) ? a.finalAdjustedPrice*a.weight : null,6)]),[0,1,2,3,4,5,6]),
    Number.isFinite(r.meanPrice) && table(['Среднее','Медиана','Минимум','Максимум','Отклонение','Вариация'],
      [[number(r.meanPrice),number(r.medianPrice),number(r.minPrice),number(r.maxPrice),number(r.selectedCount>1 ? r.stdDev : null),percent(r.selectedCount>1 ? r.variationCoeff : null)]],[0,1,2,3,4,5]),
    (r.selectedCount === 1 || Number.isFinite(r.variationCoeff)) && p(variationText(r)),
    Number.isFinite(r.total) && p('Средневзвешенная цена: '+number(r.exactWeightedPrice,6)+' ₽/м². До рубля: '+
      number(r.pricePerSqm)+' ₽/м² × '+number(+subject.area,6)+' м² = '+number(r.rawTotal,6)+
      ' ₽. После округления до тысячи: '+number(r.total)+' ₽.')
  ].filter(Boolean).join('');
  const rights = '<div class="shares-detail">'+[
    p(sharesText(r)),
    shares.length && table(['№','Правообладатель','Доля','Номинал, ₽','Поправка','До округления, ₽','Итого, ₽'],
      shares.map(({order,part:a,entry})=>[order,a.holder,a.shareFraction,number(a.exactNominal,6),
        entry ? accepted(entry.step,true) : 'Пропорционально',number(a.marketValue,6),number(a.rounded)]),[0,3,5,6]),
    ...shares.map(({entry})=>entry && p(entry.who+'. '+stepExplanation(entry,true),'decision'))
  ].filter(Boolean).join('')+'</div>';
  const references = sources.length ? sources.map(c=>'<div class="entry">'+h(c.label)+p(c.details)+p([c.url,c.rights].filter(Boolean).join(' · '),'print-note')+'</div>').join('') :
    p('Внешние таблицы не назначены. Сведения о решениях приведены рядом с каждой поправкой.');
  return lead+section('3. Расчёт сравнительного подхода',offers+steps)+section('4. Согласование и статистика',agreement)+
    section('5. Оценка долей',rights)+section('6. Источники корректировок',references);
}

export function printMaterials(files,escape) {
  return files.map(f=>{
    const title='<h2>Материал корректировки. '+escape(literal(f.name))+'</h2>';
    const content = /^image\/(?:png|jpeg|webp)$/i.test(f.mime || f.type || '') && /^blob:/.test(f.url) ?
      '<img src="'+escape(f.url)+'" alt="'+escape(literal(f.name))+'">' :
      '<p>Материал доступен отдельным файлом в комплекте отчёта.</p>';
    return '<section class="case-material">'+title+content+'</section>';
  }).join('');
}
