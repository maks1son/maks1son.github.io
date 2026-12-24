import { getSignerSnapshot } from "../signer-model-data.js";
import { formulaToExcel } from './engine.js';
import { literal, methodText, quantity, safeUrl, sharesText, usesParameter, weightText } from './export-data.js';

// The nine worksheets share the application's existing OOXML writer and
// styles. Only references generated below and validated engine AST nodes can
// enter <f>. All titles, remarks, keys and source strings are inline strings.
const sheetNames = [
  'Объект оценки','Исходные аналоги','Расчёт корректировок','Источники','Обоснования',
  'Весовые коэффициенты','Статистический анализ','Расчёт долей','Итоговая стоимость'
];
const ref = (index, location) => "'" + sheetNames[index-1] + "'!" + location;
const empty = '""';
const valid = (test, expression) => 'IF(' + test + ',' + expression + ',' + empty + ')';
const all = (...cells) => 'COUNT(' + cells.join(',') + ')=' + cells.length;
const AREA = ref(1,'$B$5');
const numeric = quantity;
const style = {money:5, moneyRaw:14, input:18, exact:19, primary:8, percentage:15, count:10, label:3, note:16};
export function calcExcelStyles(base) {
  const xf = (fmt,font,fill) => '<xf numFmtId="' + fmt + '" fontId="' + font + '" fillId="' + fill +
    '" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">' +
    '<alignment horizontal="right" vertical="center"/></xf>';
  return base.replace('<numFmts count="7">','<numFmts count="8">')
    .replace('</numFmts>','<numFmt numFmtId="171" formatCode="#,##0.00######"/></numFmts>')
    .replace('<fonts count="7">','<fonts count="8">')
    .replace('</fonts>','<font><sz val="10"/><name val="Calibri"/><color rgb="FF164CC1"/></font></fonts>')
    .replace('<fills count="6">','<fills count="7">')
    .replace('</fills>','<fill><patternFill patternType="solid"><fgColor rgb="FFFFF4D6"/><bgColor indexed="64"/></patternFill></fill></fills>')
    .replace('<cellXfs count="18">','<cellXfs count="20">')
    .replace('</cellXfs>',xf(171,7,6) + xf(171,0,0) + '</cellXfs>');
}

const text = (v,s = 4) => ({kind:'text',v,s});
const number = (v,s = style.count) => ({kind:'number',v,s});
const input = v => number(numeric(v),style.input);
const formula = (expression,v,s = style.exact) => ({kind:'formula',expression,v,s});
const date = v => ({kind:'date',v:String(v || '').replace(/T\d\d:.*/, '')});
const link = (url,title) => ({kind:'link',url:safeUrl(url),v:title});
function worksheet(tools,index,widths,note,headers,options={}) {
  const name = sheetNames[index-1];
  const rows = [], hyperlinks = [], merges = [];
  const last = tools.letter(widths.length);
  function add(values,height = 23,merge = false) {
    const i = rows.length + 1;
    if (i > 1048576) throw new Error('Слишком много строк для Excel: ' + name + '.');
    if (merge) merges.push('A'+i+':'+last+i);
    const cells = values.map((item,j)=>{
      const cell = item && typeof item === 'object' ? item : text(item);
      const addr = tools.letter(j+1) + i;
      if (cell.kind === 'formula') {
        if (cell.expression.length > 8192) throw new Error('Слишком длинная формула Excel: ' + name + '!' + addr);
        return tools.formula(addr,cell.expression,cell.v,cell.s);
      }
      if (cell.kind === 'number') return tools.number(addr,cell.v,cell.s);
      if (cell.kind === 'date') return tools.date(addr,cell.v);
      const width = merge ? widths.reduce((a,b)=>a+b,0) : widths[j];
      height = Math.max(height,tools.height(cell.v,width));
      if (cell.kind === 'link' && cell.url) {
        hyperlinks.push({ref:addr,url:cell.url});
        return tools.text(addr,cell.v,13);
      }
      return tools.text(addr,cell.v,cell.s);
    });
    rows.push({index:i,height,cells});
    return i;
  }
  // Long justifications must not disappear past Excel's 409-point row limit.
  function record(values) {
    const parts = values.map((v,j) => {
      if (typeof v !== 'string') return [v];
      const max = Math.max(42, Math.floor(widths[j] * 0.65) * 17);
      const chunks = [];
      let current = '';
      for (const char of v) {
        if (current.length >= max || (char === '\n' && current.split('\n').length >= 13)) {
          chunks.push(current);
          current = '';
        }
        current += char;
      }
      return chunks.concat(current);
    });
    const count = Math.max(...parts.map(c=>c.length));
    for (let n=0; n<count; n++) add(parts.map(c=>c[n] ?? ''));
  }
  add([text(name,1)],34,true);
  add([text(note,style.note)],30,true);
  add(headers.map(v=>text(v,2)),38);
  return {add,record,next:()=>rows.length+1, finish:()=>({name,...tools.sheet({
    rows,merges,colWidths:widths,hyperlinks,frozen:3,repeat:3,...options
  })})};
}

function objectSheet(tools,view) {
  const {subject:o,context} = view;
  const tab = worksheet(tools,1,[32,65],
    'Параметры на дату оценки. При изменении условий решения по источникам нужно сверить в деле.',
    ['Параметр','Значение'],{landscape:false});
  tab.add(['Номер отчёта',literal(o.reportNumber)]);
  tab.add(['Общая площадь, м²',input(o.area)]);
  tab.add(['Дата оценки',date(o.valuationDate)]);
  tab.add(['Дата отчёта',date(o.reportDate)]);
  tab.record(['Адрес',literal(o.address)]);
  tab.record(['Кадастровый номер',literal(o.cadastralNumber)]);
  tab.record(['Цель',literal(o.purpose)]);
  tab.record(['Условия оценки',context || 'Не указаны']);
  tab.record(['Ввод и проверка','Значения на светло-жёлтом фоне можно менять для сверки. Строки источников и обоснования фиксируют решение на момент выгрузки. Результат эксперимента не меняет исходное дело.']);
  for (const f of view.factors) tab.record([f.order+'. '+f.label,f.object]);
  // These are the parties in this case, not a lookup in today's personnel directory.
  // Append below all input rows: existing cross-sheet formulas (notably B5) stay stable.
  const signer = getSignerSnapshot(o);
  tab.record(['Заказчик оценки',literal(o.client,'Не указан')]);
  tab.record(['Оценщик по делу',signer?.person?.name || 'Подписант не сверен']);
  tab.record(['Организация оценщика',signer?.organization?.name || signer?.organization?.shortName || 'Не указана']);
  return tab.finish();
}
function offersSheet(tools,view,offers) {
  const tab = worksheet(tools,2,[7,13,21,16,19,39,17,30],
    'Номера соответствуют первичной выборке. Состав расчёта меняется в деле. Здесь можно проверить зависимость от цен и площадей.',
    ['№','В расчёте','Цена, ₽','Площадь, м²','Цена, ₽/м²','Адрес','Дата','Источник'],{fixed:2});
  for (const [i,offer] of offers.entries()) {
    const r = tab.next();
    const price = numeric(offer.price), area = numeric(offer.area);
    const calc = price > 0 && area > 0 ? price / area : '';
    const url = safeUrl(offer.url);
    tab.add([
      number(i+1,17),offer.selected ? 'Да' : 'Нет',input(price),input(area),
      formula(valid('AND(COUNT(C'+r+':D'+r+')=2,C'+r+'>0,D'+r+'>0)','C'+r+'/D'+r),calc,style.moneyRaw),
      literal(offer.address),date(offer.dealDate || offer.offerDate || offer.publishedAt || offer.published),
      url ? link(url,literal(offer.source,'Предложение №'+(i+1))) : literal(offer.source)
    ]);
  }
  return tab.finish();
}

function sourcesSheet(tools,view,matrix) {
  const tab = worksheet(tools,4,[8,35,28,20,18,61,22,20],
    'Снимки применённых редакций. В книгу не копируются исходные файлы, полные матрицы и невыбранные строки.',
    ['№','Источник, редакция','Координаты','Версия','Публикация','Метод, условия и значения','Ссылка','Права'],{fixed:1,large:true});
  if (!view.sources.length) tab.add(['—','Внешние источники не назначены. Основания приведены на листе «Обоснования».']);
  for (const c of view.sources) tab.record([
    number(c.index,17),c.title,c.location || '—',literal(c.source.versionId),date(c.source.publicationDate),
    c.details,c.url ? link(c.url,'Открыть источник '+c.index) : '—',c.rights
  ]);
  if (matrix.size) {
    tab.add(['Принятые пересечения матриц. При изменении ключа на неутверждённый результат не рассчитывается.'],35,true);
    tab.add(['№','Сопоставление','Строка объекта','Столбец аналога','Значение','Метод','Источник','Версия'].map(v=>text(v,2)),35);
    for (const [entry,linkage] of matrix) {
      const s = entry.step;
      linkage.row = tab.add([
        number(linkage.index,17),entry.who,literal(s.subjectValue),literal(s.analogValue),input(s.value),
        s.effectiveType === 'percent' ? 'Процент' : 'Коэффициент',entry.card?.index ? '[' + entry.card.index + ']' : 'Вручную',
        literal(entry.card?.source.versionId)
      ]);
    }
  }
  return tab.finish();
}

function reasonsSheet(tools,view) {
  const tab = worksheet(tools,5,[15,25,26,35,49,36,22],
    'Снимок решений на момент выгрузки. В колонке «Формула» дано выражение из дела, а вычисляемые ячейки находятся на листах расчёта.',
    ['Позиция','Фактор','Объект / аналог','Решение и источник','Обоснование и замечания','Формула на базе B','Автор и время'],{fixed:2,large:true});
  if (view.subject.calc17.scenarioReason) tab.record(['Вариант','Применение','','',literal(view.subject.calc17.scenarioReason)]);
  for (const factor of view.factors) for (const e of factor.entries) tab.record([
    e.who,factor.order + '. ' + factor.label,factor.object+' / '+e.analog,e.description,
    e.notes || '—',e.step.formula || '—',e.signature || '—'
  ]);
  for (const {part,entry} of view.shares) if (entry) tab.record([
    entry.who,'Самостоятельная доля',literal(part.shareFraction),entry.description,entry.notes || '—',
    entry.step.formula || '—',entry.signature || '—'
  ]);
  if (tab.next()===4) tab.add(['—','Без поправок']);
  return tab.finish();
}

function parameters(entry, matrix, refs, subject) {
  const s = entry?.step;
  if (!s || s.mode === 'notApplicable') return ['','',''];
  const {X,Y} = refs;
  if (s.type === 'matrix') {
    const row = matrix.get(entry)?.row;
    if (!row) throw new Error('В Excel не найдено принятое пересечение матрицы.');
    const value = ref(4,'E'+row);
    const ok = 'AND(EXACT('+X+','+ref(4,'C'+row)+'),EXACT('+Y+','+ref(4,'D'+row)+'),COUNT('+value+')=1)';
    return [formula(valid(ok,value),s.value),literal(s.subjectValue),literal(s.analogValue)];
  }
  const ratio = s.type === 'ratio' || s.type === 'index';
  // X/Y may be chosen independently of the cards. Only the engine's
  // unmodified area aliases are links, even if an override has the same value.
  const fields = subject.calc17.characteristics;
  function parameter(key, name, context, area) {
    if (!usesParameter(s,key)) return '';
    if (entry.row && s.factorId === 'f38' && s.decision?.[name] == null &&
      s.source?.[name] == null && context?.f38 == null) {
      return formula(valid(all(area),area),s[name]);
    }
    return input(s[name]);
  }
  const k = ratio ? formula(valid('AND('+all(X,Y)+','+X+'>0,'+Y+'>0)',X+'/'+Y),s.value) :
    usesParameter(s,'K') ? input(s.value) : '';
  return [k, parameter('X','subjectValue',fields?.subject,refs.S),
    parameter('Y','analogValue',fields?.analogs?.[entry.row?.id],refs.A)];
}

// Only validated expression trees may add terms to a workbook. Cell refs come
// from the active row, never from text pasted into a source or a justification.
const isInverse = step => step?.direction === 'inverse' || step?.type === 'inverse';

function operation(step,refs,share = false) {
  const {B,K,X,Y,A} = refs;
  if (!step || step.mode === 'notApplicable') return valid(all(B),B);
  const inverse = isInverse(step);
  const type = step.effectiveType;
  let expression;
  const checks = [all(B),B+'>0'];
  if (type === 'formula') {
    expression = formulaToExcel(step.expression,refs);
    const dependencies = [...new Set(step.expression.match(/[A-Za-z][A-Za-z0-9]*/g) || [])];
    for (const key of dependencies) if (key !== 'B') checks.push(all(refs[key]));
  } else {
    checks.push(all(K));
    if (type === 'absolute' || type === 'perSqm') {
      const area = type === 'absolute' && !share;
      if (area) checks.push(A+'>0');
      expression = B+(inverse?'-':'+')+K+(area?'/'+A:'');
    } else {
      let multiplier;
      if (type === 'percent') {
        const discount = step.direction === 'discount';
        multiplier = '(1'+(discount?'-':'+')+K+'/100)';
        if (discount) checks.push(K+'>=0');
      } else if (type === 'power') {
        checks.push(all(X,Y),X+'>0',Y+'>0');
        multiplier = '(('+X+'/'+Y+')^('+K+'))';
      } else if (['coefficient','inverse','ratio','index'].includes(type)) multiplier = K;
      else throw new Error('Нет формулы Excel для метода: ' + literal(type) + '.');
      if (type !== 'power') checks.push(multiplier+'>0');
      expression = B+(inverse?'/':'*')+multiplier;
    }
  }
  // The initial expression has already been parsed by the engine. An edit
  // such as a zero denominator must not silently become a zero adjustment.
  return 'IFERROR('+valid('AND('+checks.join(',')+')',expression)+',"Ошибка ввода")';
}

function chainSheet(tools,view,matrix,bounds) {
  const tab = worksheet(tools,3,[8,24,18,18,15,15,15,18,16,18,15,9,16,22],
    'Цены в ₽/м². K — ставка в процентах (−6 означает −6%), коэффициент, сумма либо показатель степени. В группе действует общая база B.',
    ['№','Шаг','До, P','База, B','K','Объект, X','Аналог, Y','На базе B','Изменение','После','Эффект, %','Учтено','Модуль','Метод'],{fixed:2,large:true});
  for (const [i,row] of view.rows.entries()) {
    const first = tab.next();
    const offer = row.documentOrdinal+3;
    let group = null, base;
    const prior = {};
    for (const factor of view.factors.length ? view.factors : [null]) {
      const entry = factor?.entries[i], s = entry?.step;
      const r = tab.next();
      const before = r === first ? ref(2,'E'+offer) : 'J'+(r-1);
      if (!s?.groupBase || s.groupBase !== group) base = 'C'+r;
      group = s?.groupBase;
      const refs = {...prior,P:'C'+r,B:'D'+r,K:'E'+r,X:'F'+r,Y:'G'+r,A:ref(2,'D'+offer),S:AREA};
      const price = s?.before ?? row.rawPricePerSqm;
      const target = s ? s.base+s.delta : price;
      const delta = s?.delta ?? 0;
      const after = s?.after ?? price;
      const rate = s?.percent == null ? null : s.percent/100;
      const expression = group ? 'C'+r+'+I'+r : 'H'+r;
      const ok = ['COUNT(C'+r+':D'+r+')=2','COUNT(H'+r+')=1','H'+r+'>0'];
      const lockedLegacy = s?.decision?.legacy && s.decision.locked && !s.source;
      if (s?.factorId === 'f01' && !lockedLegacy) ok.push('H'+r+'<=D'+r);
      const count = rate == null ? 0 : Math.abs(s.percent)>0.001 ? 1 : 0;
      const counted = s?.effectiveType === 'percent' && s.direction !== 'inverse' ?
        'ABS(E'+r+')>0.001' : 'ABS(ROUND(K'+r+',14))>0.00001';
      tab.add([
        number(row.documentOrdinal,17),factor ? factor.order+'. '+factor.label : 'Без поправок',
        formula(before,price),formula(base,s?.base ?? price),...parameters(entry,matrix,refs,view.subject),
        formula(operation(s,refs),target),
        formula(valid(all('H'+r,'D'+r),'H'+r+'-D'+r),delta),
        formula(valid('AND('+ok.join(',')+')',valid(expression+'>0',expression)),after),
        rate == null ? 'Не требуется' : formula(valid('AND('+all('I'+r,'D'+r)+',D'+r+'>0)','I'+r+'/D'+r),rate,style.percentage),
        formula(valid(all('J'+r),rate == null ? '0' : 'IF('+counted+',1,0)'),count,style.count),
        formula(valid(all('I'+r),'ABS(I'+r+')'),Math.abs(delta)),
        s ? methodText(s) : '—'
      ]);
      if (factor) prior[factor.id] = 'J'+r;
    }
    bounds.push({first,last:tab.next()-1,offer});
  }
  return tab.finish();
}

function weightsSheet(tools,view,bounds) {
  const {result,rows,subject} = view;
  const tab = worksheet(tools,6,[9,19,18,12,17,15,19,18,18,24],
    weightText(result) + ' Цены и изменения в ₽/м².',
    ['Аналог','До округления','После округления','Число поправок','Заданный вес','Вес','Вклад','Изменение','Сумма модулей','Квадрат отклонения'],{fixed:1,large:true});
  const end = rows.length+3, n = 'ROWS($A$4:$A$'+end+')', counts = '$D$4:$D$'+end, manual = '$E$4:$E$'+end;
  const total = 'SUM('+counts+')', mode = result.weightMode;
  for (const [i,row] of rows.entries()) {
    const r = tab.next();
    const {first,last,offer} = bounds[i];
    const range = col => ref(3,col+first+':'+col+last);
    const completeSum = col => valid('COUNT('+range(col)+')='+(last-first+1),'SUM('+range(col)+')');
    const validWeights = 'COUNT('+counts+')='+n;
    const assigned = mode === 'manual' ? input(subject.calc17.weights[row.id]) : '—';
    let weight;
    if (mode === 'manual') {
      weight = valid('AND('+validWeights+',COUNT('+manual+')='+n+',MIN('+manual+')>=0,SUM('+manual+')>0)','E'+r+'/SUM('+manual+')');
    } else if (mode === 'equal' || rows.length === 1) weight = valid(validWeights,'1/'+n);
    else if (mode === 'count') {
      weight = valid(validWeights,'IF('+total+'=0,1/'+n+',('+total+'-D'+r+')/('+total+'*('+n+'-1)))');
    } else throw new Error('Неизвестный метод весов в Excel.');
    const mean = ref(7,'$B$7');
    tab.add([
      number(row.documentOrdinal,17),
      formula(ref(3,'J'+last),row.finalExactPrice),
      formula(valid(all('B'+r),'ROUND(B'+r+',0)'),row.finalAdjustedPrice,style.money),
      formula(completeSum('L'),row.correctionsCount,style.count),assigned,
      formula(weight,row.weight,style.percentage),
      formula(valid(all('C'+r,'F'+r),'C'+r+'*F'+r),row.finalAdjustedPrice*row.weight),
      formula(valid(all('B'+r,ref(2,'E'+offer)),'B'+r+'-'+ref(2,'E'+offer)),row.netAdjustment),
      formula(completeSum('M'),row.grossAdjustment),
      formula(valid(all('C'+r,mean),'(C'+r+'-'+mean+')^2'),(row.finalAdjustedPrice-result.meanPrice)**2)
    ]);
  }
  return tab.finish();
}

function statsSheet(tools,view) {
  const {result:r,rows} = view;
  const tab = worksheet(tools,7,[36,25,52],
    'Рассчитано по активной выборке до назначения весов. 33% — контрольный порог метода, а не универсальная правовая норма.',
    ['Показатель','Значение','Порядок расчёта'],{landscape:true});
  const range = col => ref(6,col+'4:'+col+(rows.length+3));
  const prices = range('C');
  const cnt = 'ROWS('+prices+')';
  const full = 'B4='+cnt;
  const metric = (title,expr,v,tip,s=style.exact) => tab.add([text(title,style.label),formula(expr,v,s),tip]);
  metric('Аналоги с результатом','COUNT('+prices+')',rows.length,'Проверено по числовым итогам.',style.count);
  metric('Число поправок',valid('COUNT('+range('D')+')='+cnt,'SUM('+range('D')+')'),r.totalCorrections,'Модуль эффекта больше 0,001%.',style.count);
  metric('Среднее, ₽/м²',valid(full,'AVERAGE('+prices+')'),r.exactMeanPrice,'Без округления.');
  metric('Среднее до рубля',valid(all('B6'),'ROUND(B6,0)'),r.meanPrice,'Центр для расчёта отклонения.',style.money);
  metric('Медиана, ₽/м²',valid(full,'MEDIAN('+prices+')'),r.medianPrice,'Центральная цена или среднее двух центральных.');
  metric('Минимум, ₽/м²',valid(full,'MIN('+prices+')'),r.minPrice,'Наименьшая скорректированная цена.',style.money);
  metric('Максимум, ₽/м²',valid(full,'MAX('+prices+')'),r.maxPrice,'Наибольшая скорректированная цена.',style.money);
  const squares = rows.reduce((sum,row)=>sum+(row.finalAdjustedPrice-r.meanPrice)**2,0);
  metric('Отклонение, ₽/м²',valid('AND(B4>1,COUNT('+range('J')+')='+cnt+')','SQRT(SUM('+range('J')+')/(B4-1))'),
    rows.length>1 ? Math.sqrt(squares/(rows.length-1)) : '','Сумма квадратов отклонений от округлённого среднего, делённая на N − 1, под корнем.');
  metric('Отклонение до рубля',valid(all('B11'),'ROUND(B11,0)'),rows.length>1 ? r.stdDev : '','Числитель коэффициента вариации.',style.money);
  metric('Вариация V',valid('AND('+all('B7','B12')+',B7>0)','B12/B7'),rows.length>1 && Number.isFinite(r.variationCoeff) ? r.variationCoeff/100 : '','Отклонение / среднее.',style.percentage);
  tab.add([text('Порог метода',style.label),number(0.33,style.percentage),'Превышение требует анализа причин.']);
  metric('Проверка разброса','IF(B4=1,"Один аналог",IF(COUNT(B13:B14)<>2,"Проверить данные",IF(B13>B14,"Выше порога","В пределах порога")))',
    rows.length<2 ? 'Один аналог' : r.variationPass ? 'В пределах порога' : 'Выше порога',
    'По одному аналогу нельзя судить об однородности выборки.',17);
  metric('Сумма модулей, ₽/м²',valid('COUNT('+range('I')+')='+cnt,'SUM('+range('I')+')'),r.grossAdjustment,'Все изменения без учёта знака.');
  metric('Сумма изменений, ₽/м²',valid('COUNT('+range('H')+')='+cnt,'SUM('+range('H')+')'),r.netAdjustment,'Все изменения с учётом знака.');
  return tab.finish();
}
function sharesSheet(tools,view,matrix) {
  const {shares} = view;
  const tab = worksheet(tools,8,[25,11,12,13,19,17,24,14,12,12,19,19],
    sharesText({...view.result,shareRoundingDifference:null}),
    ['Правообладатель','Числитель','Знаменатель','Доля','Номинал, ₽','До рубля, ₽','Решение','K','X','Y','Результат, ₽','Итого, ₽'],{fixed:1,large:true});
  if (!shares.length) {
    tab.add([text('Оценено полное право. Доли не указаны.',style.note)],30,true);
    return tab.finish();
  }
  const total = ref(9,'$B$9');
  for (const {part,entry} of shares) {
    const r = tab.next(), step = entry?.step;
    const refs = {P:'E'+r,B:'E'+r,K:'H'+r,X:'I'+r,Y:'J'+r,S:AREA};
    const validFraction = 'AND(COUNT(B'+r+':C'+r+')=2,B'+r+'>0,B'+r+'<=C'+r+',INT(B'+r+')=B'+r+',INT(C'+r+')=C'+r+')';
    tab.add([
      literal(part.holder),input(part.num),input(part.den),
      formula(valid(validFraction,'B'+r+'/C'+r),part.num/part.den,style.percentage),
      formula(valid(all(total,'D'+r),total+'*D'+r),part.exactNominal),
      formula(valid(all('E'+r),'ROUND(E'+r+',0)'),part.nominal,style.money),
      entry ? methodText(step) : 'Пропорционально',...parameters(entry,matrix,refs,view.subject),
      formula(operation(step,refs,true),part.marketValue),
      formula(valid('AND('+all('K'+r)+',K'+r+'>0)','ROUND(K'+r+',-3)'),part.rounded,style.primary)
    ]);
  }
  const last = tab.next()-1;
  const fraction = 'D4:D'+last, results = 'L4:L'+last;
  const validSum = 'COUNT('+fraction+')='+shares.length;
  const sumCell = 'D'+(last+1);
  const check = view.result.shareMode === 'individual' ?
    'IF(AND('+sumCell+'>0,'+sumCell+'<1),"Часть права","Сверить")' : '"Сверить"';
  tab.add([text('Сумма долей',style.label),'','',
    formula(valid(validSum,'SUM('+fraction+')'),view.result.shareFractionTotal,style.percentage)]);
  tab.add([text('Контроль долей',style.label),formula(
    'IF(AND(COUNT('+sumCell+')=1,COUNT('+results+')='+shares.length+'),IF(ABS('+sumCell+'-1)<1E-12,"100%",'+check+'),"Сверить")',
    view.result.partialShares ? 'Часть права' : '100%',17)]);
  if (view.result.shareMode === 'proportional') {
    const totalRow = tab.next();
    tab.add([text('Сумма округлённых долей, ₽',style.label),'','','',
      formula(valid('AND(COUNT('+results+')='+shares.length+',B'+(last+2)+'="100%")','SUM('+results+')'),
        shares.reduce((sum,s)=>sum+s.part.rounded,0),style.money)]);
    tab.add([text('Разница с полным правом, ₽',style.label),'','','',
      formula(valid(all('E'+totalRow,total),'E'+totalRow+'-'+total),view.result.shareRoundingDifference,style.money)]);
  }
  return tab.finish();
}
function totalSheet(tools,view) {
  const {result:r,rows} = view;
  const tab = worksheet(tools,9,[35,24,45],
    'Полное право. Сумма показана до и после округления. Независимый расчёт долей на листе «Расчёт долей».',
    ['Показатель','Значение','Пояснение']);
  const contributions = ref(6,'G4:G'+(rows.length+3));
  const metric = (title,expr,v,tip,s=style.exact) => tab.add([text(title,style.label),formula(expr,v,s),tip]);
  metric('Число аналогов',ref(7,'B4'),rows.length,'В расчёте участвуют только выбранные предложения.',style.count);
  metric('Средневзвешенная цена, ₽/м²',valid('COUNT('+contributions+')=ROWS('+contributions+')','SUM('+contributions+')'),
    r.exactWeightedPrice,'Сумма вкладов аналогов.');
  metric('Цена за 1 м² до рубля',valid(all('B5'),'ROUND(B5,0)'),r.pricePerSqm,'Используется при оценке полного права.',style.money);
  metric('Площадь, м²',valid('AND('+all(AREA)+','+AREA+'>0)',AREA),+view.subject.area,'Из карточки объекта.');
  metric('Стоимость до округления, ₽',valid(all('B6','B7'),'B6*B7'),r.rawTotal,'Цена 1 м² × площадь.',style.moneyRaw);
  metric(r.partialShares ? 'Полное право, ₽' : 'Рыночная стоимость, ₽',valid('AND(COUNT(B8)=1,B8>=500)','ROUND(B8,-3)'),r.total,'Округление до тысячи рублей.',style.primary);
  metric('Вариация V',valid(all(ref(7,'B13')),ref(7,'B13')),r.selectedCount>1 && Number.isFinite(r.variationCoeff) ? r.variationCoeff/100 : '','Контрольный порог метода: 33%.',style.percentage);
  metric('Проверка расчёта','IF(COUNT(B9)=1,"Итог рассчитан","Проверить данные")','Итог рассчитан',
    'Если итог пуст, проверьте цены, площади, действующие параметры и веса.',17);
  if (view.shares.length) {
    metric('Проверка долей',ref(8,'B'+(view.shares.length+5)),r.partialShares ? 'Часть права' : '100%','Сумма долей и проверка их расчёта.',17);
    if (r.shareMode === 'individual') {
      metric('Оцениваемая часть права',ref(8,'D'+(view.shares.length+4)),r.shareFractionTotal,
        'При неполном составе долей остаток не оценивается.',style.percentage);
      if (view.shares.length===1) metric('Оцениваемая доля, ₽',ref(8,'L4'),view.shares[0].part.rounded,
        'Самостоятельная оценка доли после округления.',style.primary);
    }
    if (r.shareMode === 'proportional') metric('Разница округления долей, ₽',ref(8,'E'+(view.shares.length+7)),
      r.shareRoundingDifference,'Остаток не распределяется между собственниками.',style.money);
  }
  if (view.subject.calc17.scenarioReason) tab.record(['Основание выбора варианта','',literal(view.subject.calc17.scenarioReason)]);
  return tab.finish();
}

export function calcSheets(tools,view,offers) {
  const matrix = new Map();
  for (const e of [...view.factors.flatMap(f=>f.entries),...view.shares.map(s=>s.entry)]) {
    if (e?.step.applied && e.step.type === 'matrix') matrix.set(e,{index:matrix.size+1});
  }
  const sources = sourcesSheet(tools,view,matrix);
  const bounds = [];
  return [
    objectSheet(tools,view),offersSheet(tools,view,offers),chainSheet(tools,view,matrix,bounds),
    sources,reasonsSheet(tools,view),weightsSheet(tools,view,bounds),statsSheet(tools,view),
    sharesSheet(tools,view,matrix),totalSheet(tools,view)
  ];
}
