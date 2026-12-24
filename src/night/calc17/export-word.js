import {
  accepted, characteristic, date, literal, safeUrl, methodText, number, percent, partialShareTitle, sharesText, stepExplanation,
  variationText, weightText
} from './export-data.js';
import { legacySourceNote } from '../legacy-source-note.js';

// Keys are w14:paraId from the verified corporate template. A label, a blank
// cell or an ordinal position is not an identity (in particular there is no
// number 9 between furniture and floor in donor table 12.2).
const anchors = {
  overview:'5E78036E', comparison:'4533938F', chain:'08243BD1', area:'5A5A8953',
  statistics:'0AE44736', shares:'08D4EAFC'
};
const tablePattern = /<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g;
const paragraphPattern = /<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g;
const idOf = value => value.match(/^<w:\w+\b[^>]*\bw14:paraId="([0-9A-F]+)"/)?.[1];
const cleanIds = str => str.replace(/\s+w14:(?:paraId|textId)="[^"]*"/g,'');
const keep = xml => xml.replace(/<w:pPr>(?:<w:pStyle\b[^>]*\/>)?/g,'$&<w:keepNext/>');
const unfetter = xml => xml.replace(/<w:keep(?:Lines|Next)\b[^>]*\/>/g,'');
function partAt(xml, id) {
  const match = new RegExp('<w:p\\b[^>]*\\bw14:paraId="' + id + '"[^>]*>').exec(xml);
  if (!match) throw new Error('Шаблон Word: отсутствует абзац ' + id + '.');
  return match.index;
}
function between(xml, first, next, value) {
  const start = partAt(xml,first);
  const end = partAt(xml,next);
  if (end <= start) throw new Error('Шаблон Word: изменён порядок разделов расчёта.');
  const bookmarks = xml.slice(start,end).match(/<w:bookmark(?:Start|End)\b[^>]*\/>/g) || [];
  return xml.slice(0,start) + bookmarks.join('') + value + xml.slice(end);
}
function renderedRowFactory(sourceRows, {cells,cell}) {
  const donors = new Map(sourceRows.map(row => [idOf(row),row]));
  return (id, values, together = false) => {
    const row = donors.get(id);
    if (!row) throw new Error('Шаблон Word: отсутствует строка ' + id + '.');
    const filled = cells(row, original => original.map((item, i) =>
      cell(item, i < values.length ? values[i] : '')));
    const clean = unfetter(cleanIds(filled));
    return together ? keep(clean) : clean;
  };
}
function overview(row, view) {
  const {factors} = view;
  const header = row('5E78036E',['№','Фактор','Способ расчёта','Источники и решения'],true);
  const data = factors.map(f => {
    const unique = list => [...new Set(list)].join('; ');
    const choices = unique(f.entries.map(e => e.card ? '[' + e.card.index + '] ' + e.card.title :
      e.step.mode === 'notApplicable' ? 'Не требуется' :
        e.step.decision?.legacy ? 'Перенос из прежнего расчёта' : 'Решение оценщика'));
    return row('48963142',[String(f.order),f.label,unique(f.entries.map(e=>methodText(e.step))),choices],
      factors.length<=5 && f.order<factors.length);
  });
  if (!factors.length) data.push(row('48963142',['—','Нет факторов','Без поправок','—']));
  return [header,...data].map((r,i) => r.replace(/<w:trPr\b[^>]*>[\s\S]*?<\/w:trPr>/,'').replace(/^<w:tr\b[^>]*>/,
    '$&<w:trPr><w:cantSplit/>' + (!i ? '<w:tblHeader/>' : '') + '</w:trPr>')).join('');
}

function comparison(row, view, selected, numbers) {
  const {subject,factors} = view;
  const standard = new Map([
    ['f07','Условия продажи'],['f08','Условия сделки'],['f02','Дата оценки / предложения'],
    ['f06','Условия финансирования'],['f04','Имущественные права'],['f12','Местоположение'],
    ['f54','Отделка'],['f44','Этаж / этажность'],['f38','Общая площадь, м²'],
    ['f47','Балкон'],['f24','Материал стен'],['f56','Мебель'],['f53','Состояние']
  ]);
  for (const factor of factors) if (factor.id !== 'f01') standard.set(factor.id, factor.label);
  const result = [row(anchors.comparison,['№','Элементы сравнения','Объект оценки',...numbers],true)];
  const add = (label,object,get) => result.push(row('7F51C441',
    [String(result.length),label,object,...selected.map(get)]));
  add('Тип объекта','Квартира',a=>literal(a.propertyType,'Квартира'));
  for (const [id,label] of standard) {
    add(label, characteristic(subject,null,id), a=>characteristic(subject,a,id));
  }
  add('Цена предложения, руб.','—',a=>number(a.price));
  add('Цена 1 м², руб.','—',a=>number(a.initialPricePerSqm));
  add('Источник информации','Материалы дела',a=>literal(a.url || a.source));
  return result;
}

function chain(row, view, selected, numbers, offset, last) {
  const {subject, factors, result} = view;
  const rows = [
    row(anchors.chain,['№','Корректировки','Объект оценки',...numbers],true),
    row('150DEF25',['1','Цена предложения, руб.','—',...selected.map(r=>number(r.price))],true),
    row('5AA0C8E8',['','Общая площадь, м²',number(+subject.area,6),...selected.map(r=>number(r.area,6))],true),
    row('33853291',['','Цена 1 м², руб.','—',...selected.map(r=>number(r.initialPricePerSqm))])
  ];
  for (const f of factors) {
    const entries = f.entries.slice(offset,offset+selected.length);
    const label = f.label + (entries.some(e=>e.step.groupBase) ? ' (общая база)' : '');
    // The vertical merge groups each characteristic, accepted adjustment and
    // outgoing price. Step numbers are independent of the donor's rows 14–17.
    rows.push(
      row('168F6F11',['',f.order + '. ' + label,f.object,...entries.map(e=>e.analog)],true),
      row('524D0CB3',['','Принято',...entries.map(e=>accepted(e.step))],true),
      row('2BBE495D',['','После поправки, руб./м²',...entries.map(e=>number(e.step.rounded))])
    );
  }
  rows.push(
    row('1FA44BB1',['Расчёт весовых коэффициентов'],true),
    row('39CCEC2F',['14','Количество корректировок',...selected.map(r=>String(r.correctionsCount))],true),
    row('03437E09',['15','Удельный вес аналога',...selected.map(r=>number(r.weight,6,4))],last)
  );
  if (last) rows.push(
    row('1E292036',['16','Средневзвешенная цена 1 м², руб.',number(result.pricePerSqm)],true),
    row('52FE0FFC',['17','Стоимость полного права, руб.',number(result.rawTotal,6) + '\nОкруглённо ' + number(result.total)])
  );
  return rows;
}

function area(row, view, selected, numbers, offset) {
  const area = view.factors.find(f=>f.id === 'f38');
  const steps = area?.entries.slice(offset,offset+selected.length).map(e=>e.step);
  const cells = fn => steps ? steps.map(fn) : selected.map(()=>'Не включена');
  return [
    row(anchors.area,['Показатели','Объект оценки',...numbers],true),
    row('1775A64D',['Площадь, м²',number(+view.subject.area,6),...selected.map(r=>number(r.area,6))]),
    row('0F95148F',['Решение','—',...cells(s=>accepted(s))]),
    row('2E818575',['Влияние, руб./м²','—',...cells(s=>s.mode === 'notApplicable' ? '—' : number(s.delta,4))])
  ];
}

function statistics(row, view, selected, last) {
  const r = view.result;
  const rows = [
    row(anchors.statistics,['Аналоги продажи',...selected.map(a=>String(a.documentOrdinal))],true),
    row('02D8F948',['Цена после поправок, руб./м²',...selected.map(a=>number(a.finalAdjustedPrice))])
  ];
  if (last) rows.push(
    row('11477F1E',['Среднее, руб./м²',number(r.meanPrice)]),
    row('11477F1E',['Медиана, руб./м²',number(r.medianPrice)]),
    row('11477F1E',['Минимум / максимум, руб./м²',number(r.minPrice) + ' / ' + number(r.maxPrice)]),
    row('71959BBD',['Среднеквадратическое отклонение, руб./м²',number(r.selectedCount>1 ? r.stdDev : null)]),
    row('293BAF4A',['Коэффициент вариации',percent(r.selectedCount>1 ? r.variationCoeff : null)])
  );
  return rows;
}

function shares(row, view, selected) {
  const {result} = view;
  const value = (id,label,get) => row(id,[label,...selected.map(get)]);
  if (!selected.length) return [
    row(anchors.shares,['Параметр','Значение'],true),
    row('1F7DF3E4',['Стоимость полного права, руб.',number(result.total)])
  ];
  return [
    row(anchors.shares,['Параметр','Значение'],true),
    value('1F7DF3E4','Стоимость полного права, руб.',()=>number(result.total)),
    value('3E721815','Оцениваемая доля',s=>literal(s.shareFraction)),
    value('3E721815','Правообладатель',s=>literal(s.holder)),
    value('54E9E798','Номинальная стоимость, руб.',s=>number(s.nominal)),
    value('1F9B7002','Корректировка доли',s=>s.step ? accepted(s.step,true) : 'Не применялась'),
    value('68D84048','Стоимость до округления, руб.',s=>number(s.marketValue,6)),
    value('04AB1F64','Стоимость округлённо, руб.',s=>number(s.rounded))
  ];
}

function populateTables(xml, view, tools) {
  const seen = new Set();
  const populated = xml.replace(tablePattern, table => {
    const donor = tools.rows(table);
    const key = Object.keys(anchors).find(name => anchors[name] === idOf(donor[0] || ''));
    if (!key) return table;
    if (seen.has(key)) throw new Error('В шаблоне Word повторяется таблица ' + key + '.');
    seen.add(key);
    const row = renderedRowFactory(donor,tools);
    if (key === 'overview') return table.slice(0,table.indexOf('<w:tr')) + overview(row,view) + '</w:tbl>';
    const index = {comparison:18,chain:19,area:20,statistics:21,shares:22}[key];
    const items = key === 'shares' ? view.result.shares : view.rows;
    const pages = [];
    for (let start=0; start<Math.max(items.length,1); start+=5) {
      const selected = items.slice(start,start+5);
      const last = start+selected.length >= items.length;
      const numbers = selected.map(a=>'Аналог №'+a.documentOrdinal);
      let rows;
      if (key === 'comparison') rows = comparison(row,view,selected,numbers);
      if (key === 'chain') rows = chain(row,view,selected,numbers,start,last);
      if (key === 'area') rows = area(row,view,selected,numbers,start);
      if (key === 'statistics') rows = statistics(row,view,selected,last);
      if (key === 'shares') rows = shares(row,view,selected);
      if (start) {
        const caption = 'Таблица 12.' + (index-17) + ' (продолжение). ' + (key === 'shares' ?
          'Доли № ' + (start+1) + '–' + (start+selected.length) : numbers.join(', ')) +
          (last && (key === 'chain' || key === 'statistics') ? '. Итоги по всей выборке' : '');
        const cont = keep(tools.paragraph(caption));
        pages.push(index<=19 ? cont.replace('<w:keepNext/>','<w:keepNext/><w:pageBreakBefore/>') : cont);
      }
      pages.push(tools.fit(table,rows,selected.length || 1,index));
    }
    return pages.join('');
  });
  if (seen.size !== Object.keys(anchors).length) throw new Error('В шаблоне Word не найден полный набор расчётных таблиц.');
  return populated;
}

// Replace the static city case study rather than labelling its pictures,
// dates or macroeconomic numbers as measurements for another subject. Keep
// bookmark targets and editable TOC fields in both Word and Writer.
function contextualChapters(xml,view,tools,p) {
  const {subject,context} = view;
  const captions = new Map([
    // This local product computes the report. Delivering an XLSX does not mean
    // Microsoft Excel was installed or used to produce the signed document.
    ['73F4A216','Расчёты выполнены в расчётном модуле программы по данным этого дела. В таблицах показаны округлённые значения. При проверке по отображаемым значениям возможны отличия из-за округления. Для расчёта программа использует исходные значения в соответствии с выбранной методикой.'],
    ['39E7F74B','8.1. Территория оценки'],['3C842EF6','8.1. Территория оценки'],
    ['4FD0D12A','9.1.1. Условия анализа'],['3937CDC1','9.1.1. Условия анализа'],
    ['2B81560B','9.1.2. Территория и период наблюдений'],['2CDD2687','9.1.2. Территория и период наблюдений'],
    ['6F2B6609','9.3. Обзор рынка недвижимости'],['35664619','9.3. Обзор рынка недвижимости']
  ]);
  const location = [subject.calc17?.context?.region,subject.calc17?.context?.city,subject.district]
    .map(x=>literal(x,'')).filter(Boolean).join(', ');
  const intervals = [...new Set(view.sources.map(({source:s})=>[s.periodFrom,s.periodTo]
    .filter(Boolean).map(x=>date(x)).join(' – ')).filter(Boolean))];
  // The optional legacy rendering retains its table sequence, without retaining a single donor cell.
  const locationBody = tools.legacyLayout ?
    '<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid><w:gridCol w:w="2400"/><w:gridCol w:w="6300"/></w:tblGrid>' +
    [['Адрес объекта',literal(subject.address)],['Территория, указанная в деле',location || 'Не указана отдельно']].map(row =>
      '<w:tr>'+row.map(text=>'<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>'+p(text)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>' :
    p('Адрес объекта: ' + literal(subject.address) + '.') + (location ? p('Территория: '+location+'.') : '');
  xml = between(xml,'091DB781','642B3398',locationBody);
  // No unattributed wear-scale image or generic neighbourhood ratings from the donor.
  xml = between(xml,'2317EC6E','14A7B103','');
  xml = between(xml,'500824A6','2B81560B',p(context || 'Условия анализа приведены в описании объекта и первичной выборки.'));
  xml = between(xml,'1BCEB153','725DB2A2',
    p('Дата оценки: ' + date(subject.valuationDate) + '. ' + (intervals.length ?
      'Периоды наблюдений в принятых источниках: ' + intervals.join('; ') + '.' :
      'Периоды наблюдений в источниках не указаны.')) +
    p('Ограничения источников приведены в разделе 5.2. Макроэкономические показатели без подтверждённого источника в расчёт не включены.'));
  xml = between(xml,'6EF6679F','61352025',
    p(tools.marketOverview || 'Анализ ограничен предложениями, включёнными в первичную выборку дела. Они перечислены в разделе 9.4.'));
  return xml.replace(paragraphPattern, block=>{
    const caption=captions.get(idOf(block));
    if (!caption) return block;
    let first=true;
    return block.replace(/<w:footnoteReference\b[^>]*\/>/g,'')
      .replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, t=>{
        if (/^<w:t\b[^>]*>(?:…|\.{3})<\/w:t>$/.test(t)) return t;
        if (!first) return '';
        first=false;
        return '<w:t xml:space="preserve">'+caption+'</w:t>';
      });
  });
}
// A legacy manual correction is not evidence for the donor city's geography or a period.
export function legacyChapters(xml,subject,tools) {
  return contextualChapters(xml,{subject, context:tools.macroPeriod ? 'Указанный период: '+tools.macroPeriod+'.' : '',sources:[]},{...tools,legacyLayout:true},tools.paragraph);
}
export async function trimTemplateNotes(zip,xml) {
  const path = 'word/footnotes.xml';
  if (!zip.file(path) || /<w:footnoteReference\b/.test(xml)) return;
  const footnotes=await zip.file(path).async('string');
  zip.file(path,footnotes.replace(/<w:footnote\b[^>]*\bw:id="[1-9]\d*"[^>]*>[\s\S]*?<\/w:footnote>/g,''));
  zip.remove('word/_rels/footnotes.xml.rels');
}

// Whole donor paragraphs must go, including images, cached values and their
// links. PR then prunes orphaned relationships and binary media from the ZIP.
export function calcWord(xml, view, tools) {
  const {result:r,subject,rows,factors,sources} = view;
  const p = (text,heading=false) => {
    const block = tools.paragraph(text).replace('<w:sz w:val="22"/>','<w:sz w:val="20"/>');
    return heading ? keep(block).replace('<w:rPr>','<w:rPr><w:b/>') : block;
  };
  // Raw LF in w:t is not a Word line break. Keep editable text and its
  // existing styles, but preserve the assessor's explicit paragraph layout.
  const decisionParagraph = text => p(text).replace(
    /(<w:t\b[^>]*>)([^<]*)(<\/w:t>)/gu,
    (_,start,value,end) => start + value.replace(/\r\n?|\n/g, '</w:t><w:br/><w:t xml:space="preserve">') + end);
  const title = [partialShareTitle(r), 'Стоимость полного права: ' + number(r.total) + ' руб.']
    .filter(Boolean).map(line=>p(line,true).replace('<w:pPr>','<w:pPr><w:jc w:val="center"/>')).join('');
  const reference = sources.length ? sources.map(c=>p(c.label + '. ' + c.details + (c.url ? '. ' + c.url : ''))).join('') :
    p('Внешние источники корректировок не указаны. Решения и основания приведены в разделе 12.');
  const adjustments = [
    p('База B — цена до шага или на входе в группу. К предыдущей цене P прибавляется разница между результатом формулы на базе B и самой базой. Цены в таблице 12.2 показаны до рубля; промежуточного округления в цепочке нет.'),
    view.context && p('Условия оценки. ' + view.context + '.'),
    subject.calc17.scenarioReason && p('Основание выбора варианта: ' + literal(subject.calc17.scenarioReason)),
    ...factors.flatMap(f=>[
      p(f.order + '. ' + f.label,true),
      ...f.entries.map(entry=>decisionParagraph(entry.who + '. ' + stepExplanation(entry)))
    ]),
    !factors.length && p('В расчёт не включены корректировки.'),
    !factors.some(f=>f.id==='f07') && p('Условия продажи показаны в таблице 12.1. Отдельная поправка на них не назначена.'),
    ...view.warnings.map(w=>p('Для проверки: ' + w))
  ].filter(Boolean).join('');
  const agreement = [
    p(weightText(r)),
    ...rows.map(a=>p('Аналог №' + a.documentOrdinal + ': ' + number(a.finalAdjustedPrice) + ' × ' +
      number(a.weight,8) + ' = ' + number(a.finalAdjustedPrice * a.weight,6) +
      ' руб./м². Изменение: ' + number(a.netAdjustment,4) + '; сумма модулей: ' + number(a.grossAdjustment,4) + ' руб./м².')),
    p('Средневзвешенная цена: ' + number(r.exactWeightedPrice,6) + ' руб./м²; до рубля: ' + number(r.pricePerSqm) + ' руб./м².'),
    p(subject.reportTextOverrides?.finalSummaryText || 'Стоимость полного права по сравнительному подходу:',true),
    p(number(r.pricePerSqm) + ' руб./м² × ' + number(+subject.area,6) + ' м² = ' + number(r.rawTotal,6) +
      ' руб. После округления до тысячи: ' + number(r.total) + ' руб.')
  ].join('');
  const shareDetails = p(sharesText(r)) + view.shares.map(({part,entry,order}) => p(
    'Доля №' + order + ', ' + literal(part.shareFraction) + ': ' + number(r.total) + ' × ' +
    literal(part.shareFraction) + ' = ' + number(part.exactNominal,6) + ' руб. ' +
    (entry ? stepExplanation(entry,true) + ' ' : '') + 'Округлённо: ' + number(part.rounded) + ' руб.')).join('');
  xml = populateTables(xml,view,tools);
  xml = contextualChapters(xml,view,tools,p);
  xml = between(xml,'7629BED9','707FF5D9',reference + p('Источники предложений перечислены в приложении №3.'));
  xml = between(xml,'000E53AA','01089D63',p('Сведения о каждом аналоге приведены в таблице 12.1. Знак «—» означает, что значение не указано или не относится к данной ячейке. Ноль показывается только как принятое числовое решение.'));
  xml = between(xml,'07A85545','792BF3DF','');
  xml = between(xml,'41947B8A','667136A3',adjustments);
  xml = between(xml,'36D92CE8','08D69400','');
  xml = between(xml,'2AF87528','43CDA8B6',p('Отбор аналогов и проверка достоверности данных проводятся оценщиком. Показатели разброса сами по себе не подтверждают достаточность информации.') + p('Среднее рассчитывается по скорректированным ценам, без весов. Для отклонения используется сумма квадратов разностей с округлённым средним, делённая на N − 1 при N > 1. Отклонение округляется до рубля.'));
  xml = between(xml,'68E34F0A','735C29C4',p(variationText(r)));
  xml = between(xml,'31BB3D10','2954ABCE',agreement);
  xml = between(xml,'304FC817','1ABA3502',shareDetails);
  xml = between(xml,'30DCFFF8','38EFCA08','');
  const individual = new Map([
    ['1D03461C',p('________________________')],
    ['3B3EBED4',p('Директор ' + literal(subject.company,'ООО «РусОценка»') + ' ________________________')],
    ['33911E5D',p('Класс жилья: ' + literal(subject.calc17?.context?.housingClass || subject.housingClass,'не указан') + '.')],
    ['12F1373D',''],
    ['3047EE81',''],
    ['003E7EA9',p('Характеристики, использованные для сопоставления с аналогами, приведены в таблице 12.1.')],
    ['6C0E2757',p('Рынок: ' + literal(subject.calc17?.context?.market || subject.market,'не указан') + '.')],
    ['6146AB6D',p('Адрес объекта: ' + literal(subject.address) + '.')],
    ['371775F6',p('Применён сравнительный подход. Характеристики выборки приведены в разделе 9.4, расчёт по выбранным аналогам — в разделе 12.')],
    ['6A9BC0DA',p('Использованы цены предложений из материалов дела.')],
    ['32F99B69',p('В расчёте участвуют аналоги № ' + rows.map(row=>row.documentOrdinal).join(', ') + '.')],
    ['428A887A',''],
    ['71138E8A',p('Принятые факторы и их влияние на стоимость раскрыты в разделе 12.')],
    ['57A27BEC',p('Единица сравнения — цена за 1 м² общей площади.')],
    ['2F7F810E',p('Состав и последовательность решений указаны в таблице 12.2.')],
    ['6331BFC1',p('Оценщик ____________________ ' + literal(subject.appraiser,''))],
    ['108F67B5',title]
  ]);
  // Keep the new landscape table on its own page, without exporting an empty
  // page when the preceding table already ends at the physical page boundary.
  // The donor's separate break paragraph inherited keepNext. Move the break
  // to the actual heading, preserving all other paragraphs, sections and data.
  xml = xml.replace(/(<w:p\b(?=[^>]*\bw14:paraId="3E5164DD")[^>]*>[\s\S]*?<\/w:p>)\s*(<w:p\b(?=[^>]*\bw14:paraId="53974514")[^>]*>[\s\S]*?<\/w:p>)/,
    (pair, spacer, heading) => !/<w:t\b/.test(spacer) && /<w:br w:type="page"\s*\/>/.test(spacer) && heading.includes('<w:keepLines/>')
      ? heading.replace('<w:keepLines/>','<w:keepLines/><w:pageBreakBefore/>') : pair);
  return xml.replace(paragraphPattern, block => individual.get(idOf(block)) ?? block);
}

export function calcAppendix(xml, rels, view, {paragraph,escape,heading}) {
  const end = heading(xml,'ПРИЛОЖЕНИЕ №4');
  if (!end) throw new Error('В шаблоне Word не найден конец приложения №3.');
  const links = [];
  const list = view.sources.map(c => {
    const rid = 'rIdCalcSource' + c.index;
    let url = '';
    if (c.url) {
      links.push('<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + escape(c.url) + '" TargetMode="External"/>');
      url = '<w:p><w:pPr><w:wordWrap w:val="1"/></w:pPr><w:hyperlink r:id="' + rid + '"><w:r><w:rPr><w:u w:val="single"/><w:sz w:val="20"/></w:rPr><w:t>' + escape(c.url) + '</w:t></w:r></w:hyperlink></w:p>';
    }
    return paragraph(c.label + '. ' + c.rights + '.') + url;
  });
  const insert = list.length ? keep(paragraph('Источники корректировок')) + list.join('') : '';
  return {xml:xml.slice(0,end.start) + insert + xml.slice(end.start), rels:rels.replace('</Relationships>',()=>links.join('')+'</Relationships>')};
}

// Historical releases are immutable; a fresh run of the original method
// keeps all legacy amounts and labelled columns, but must not cite a source
// merely because a donor DOCX contained that publisher's example.
export function legacyWord(xml,subject,rows,tools) {
  const p=tools.paragraph;
  xml=legacyChapters(xml,subject,tools);
  const url=safeUrl(tools.legacyLink);
  const sourceNotice=legacySourceNote(tools.legacyOffers,rows);
  const reference=[
    url ? 'Общая ссылка, заданная для дела (не реквизиты строки поправки): '+url+'.' :
      'Использован прежний расчёт дела. Подтверждённые редакции источников поправок не назначены.',
    sourceNotice
  ].filter(Boolean).join(' ');
  const descriptions = new Map([
    ['33911E5D','Класс жилья: '+literal(subject.housingClass,'не указан')+'.'],
    ['000E53AA','Сведения об аналогах приведены в таблице 12.1. Неуказанные характеристики не считаются совпавшими.'],
    ['10B3D5A0','Отдельная поправка на передачу прав в прежней модели не рассчитывается.'],
    ['37D12203','Отдельная поправка на финансирование не рассчитывается. Условия продажи учитываются отдельно от торга только в расчёте с библиотекой корректировок.'],
    ['2954AF43','Отдельная поправка на местоположение не рассчитана.'],
    ['42A04207','Отдельная поправка на мебель и технику не рассчитана.'],
    ['5B90EBD7','Принятые поправки на площадь показаны в таблице 12.3.'],
    ['4FEDB5BA',reference]
  ]);
  const remove=new Set(['6D6177B6','59AD1CC5','613593F2','5E271CD6','1D8A1ABB','5C923004',
    '6F48EC48','5D1AD3FD','6943729D','48FA13D6','3CD7E0BE']);
  xml=between(xml,'7629BED9','707FF5D9',p(reference)+p('Данные предложений перечислены в приложении №3.'));
  xml=between(xml,'304FC817','14A3F755','');
  xml=xml.replace(paragraphPattern, block=>{
    const id=idOf(block);
    if (remove.has(id)) return '';
    return descriptions.has(id) ? p(descriptions.get(id)) : block;
  });
  const legacy=[
    ['Торг','tradeAdjustment'],['Отделка','finishAdj'],['Материал стен','wallAdj'],
    ['Этаж','floorAdj'],['Площадь','areaAdj']
  ];
  const factors=legacy.map(([label,key],index)=>({
    order:index+1,label,entries:rows.map(r=>({step:{
      type:'percent',mode:'confirmed',value:r[key],decision:{legacy:true}
    }}))
  }));
  return xml.replace(tablePattern, table=>{
    const donor=tools.rows(table);
    if (idOf(donor[0] || '')!==anchors.overview) return table;
    return table.slice(0,table.indexOf('<w:tr'))+overview(renderedRowFactory(donor,tools),{factors})+'</w:tbl>';
  });
}

export function adjustmentDrafts(view) {
  const result={};
  for (const [key,id] of Object.entries({
    tradeExplanation:'f01',dateExplanation:'f02',finishDescText:'f54',finishAdjText:'f54',
    wallMaterialText:'f24',floorAdjText:'f44',conditionText:'f53',balconyText:'f47'
  })) {
    const f=view.factors.find(f=>f.id===id);
    result[key]=f ? f.entries.map(e=>e.who+'. '+stepExplanation(e)).join('\n') : 'Фактор не включён в расчёт.';
  }
  return result;
}
