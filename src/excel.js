/**
 * Детерминированный генератор расчётной книги Excel (.xlsx) с живыми формулами (OOXML + JSZip).
 *
 * Листы книги:
 * 1. «Сравнительный подход» — полная расчётная таблица по методике Лейфера (торг, отделка, стены,
 *    этаж, площадь, Ki, веса, V ≤ 33%, итог и расчёт долей) на живых формулах Excel.
 * 2. «Выборка рынка (Табл. 15-16)» — все объявления дела + Таблица 16 на формулах MIN/MAX/AVERAGE/MEDIAN/STDEV.
 * 3. «Сводка и ФСО» — реквизиты дела, оценщика и программный контроль качества ФСО.
 */

import JSZip from 'jszip';
import {
  calculateValuation,
  calculatePrimaryMarketStats,
  calculateAnalogAudit,
  evaluateCaseQuality,
} from './model.js';

function escXml(val) {
  return String(val == null ? '' : val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Конвертирует 1-based индекс колонки в буквенное обозначение Excel (1 -> A, 27 -> AA).
 */
export function colLetter(colIdx) {
  let n = colIdx;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - 1) / 26);
  }
  return str;
}

function cellStr(ref, text, style = 4) {
  return `<c r="${ref}" t="inlineStr" s="${style}"><is><t>${escXml(text)}</t></is></c>`;
}

function cellNum(ref, num, style = 10) {
  const val = Number.isFinite(Number(num)) ? Number(num) : 0;
  return `<c r="${ref}" s="${style}"><v>${val}</v></c>`;
}

function cellFormula(ref, formula, cachedVal, style = 5) {
  const fXml = `<f>${escXml(formula)}</f>`;
  if (typeof cachedVal === 'string') {
    return `<c r="${ref}" t="str" s="${style}">${fXml}<v>${escXml(cachedVal)}</v></c>`;
  }
  const val = Number.isFinite(Number(cachedVal)) ? Number(cachedVal) : 0;
  return `<c r="${ref}" s="${style}">${fXml}<v>${val}</v></c>`;
}

function buildWorksheetXml({ rows, colWidths = [], merges = [] }) {
  const colsXml = colWidths.length
    ? `<cols>${colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    : '';

  const rowsXml = rows
    .map(r => {
      const ht = r.height ? ` ht="${r.height}" customHeight="1"` : '';
      return `<row r="${r.index}"${ht}>${r.cells.join('')}</row>`;
    })
    .join('');

  const mergesXml = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
    : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="19"/>
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
  ${mergesXml}
  <pageSetup orientation="landscape" paperSize="9" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="4">
    <numFmt numFmtId="164" formatCode="#,##0&quot; ₽&quot;"/>
    <numFmt numFmtId="165" formatCode="#,##0.0"/>
    <numFmt numFmtId="166" formatCode="0.00%"/>
    <numFmt numFmtId="167" formatCode="#,##0"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="13"/><name val="Calibri"/><color rgb="FF1E3A8A"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF1D4ED8"/></font>
  </fonts>
  <fills count="6">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E40AF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;
}

function buildComparativeSheet(objectData, analogs, res) {
  const o = objectData || {};
  const selected = (analogs || []).filter(a => a.selected);
  const tradeAdj = Number.isFinite(Number(o.tradeAdjustment)) ? Number(o.tradeAdjustment) : -6.0;
  const rows = [];
  const merges = [];

  const totalCols = Math.max(3, 2 + selected.length);
  const lastCol = colLetter(totalCols);

  rows.push({
    index: 1,
    height: 26,
    cells: [cellStr('A1', `Расчёт сравнительного подхода (методика Лейфера / ФСО №7) — Дело № ${o.reportNumber || '—'}`, 1)],
  });
  merges.push(`A1:${lastCol}1`);

  rows.push({
    index: 2,
    cells: [cellStr('A2', 'Адрес объекта', 3), cellStr('B2', o.address || '—', 4)],
  });
  merges.push(`B2:${lastCol}2`);

  rows.push({
    index: 3,
    cells: [cellStr('A3', 'Кадастровый номер', 3), cellStr('B3', o.cadastralNumber || '—', 4)],
  });
  rows.push({
    index: 4,
    cells: [cellStr('A4', 'Дата оценки', 3), cellStr('B4', o.valuationDate || '—', 4)],
  });
  rows.push({
    index: 5,
    cells: [cellStr('A5', 'Общая площадь объекта, м²', 3), cellNum('B5', Number(o.area) || 0, 6)],
  });
  rows.push({
    index: 6,
    cells: [cellStr('A6', 'Этаж / этажность', 3), cellStr('B6', `${o.floor || '—'}/${o.totalFloors || '—'}`, 4)],
  });
  rows.push({
    index: 7,
    cells: [cellStr('A7', 'Материал стен / Отделка', 3), cellStr('B7', `${o.wallMaterial || 'панель'} / ${o.finish || 'улучшенная'}`, 4)],
  });
  rows.push({
    index: 8,
    cells: [cellStr('A8', 'Поправка на торг (единая), %', 3), cellNum('B8', tradeAdj / 100, 7)],
  });

  // Заголовок таблицы расчёта (строка 10)
  const headerCells = [cellStr('A10', 'Показатель / Элемент сравнения', 2), cellStr('B10', 'Объект оценки', 2)];
  selected.forEach((_, idx) => {
    headerCells.push(cellStr(`${colLetter(3 + idx)}10`, `Аналог №${idx + 1}`, 2));
  });
  rows.push({ index: 10, height: 24, cells: headerCells });

  const audits = selected.map(a => {
    const matched = (res.rows || []).find(r => r.id === a.id);
    return matched?.audit || calculateAnalogAudit(a, o, tradeAdj, res.totalCorrections, res.selectedCount);
  });

  // Строка 11: Адрес
  rows.push({
    index: 11,
    height: 30,
    cells: [
      cellStr('A11', 'Адрес', 3),
      cellStr('B11', o.address || '—', 4),
      ...selected.map((a, i) => cellStr(`${colLetter(3 + i)}11`, a.address || '—', 4)),
    ],
  });

  // Строка 12: Цена предложения, ₽
  rows.push({
    index: 12,
    cells: [
      cellStr('A12', 'Цена предложения, ₽', 3),
      cellStr('B12', '—', 4),
      ...selected.map((a, i) => cellNum(`${colLetter(3 + i)}12`, Number(a.price) || 0, 5)),
    ],
  });

  // Строка 13: Площадь, м²
  rows.push({
    index: 13,
    cells: [
      cellStr('A13', 'Общая площадь, м²', 3),
      cellFormula('B13', 'B5', Number(o.area) || 0, 6),
      ...selected.map((a, i) => cellNum(`${colLetter(3 + i)}13`, Number(a.area) || 0, 6)),
    ],
  });

  // Строка 14: Цена 1 м² до корректировок (=C12/C13)
  rows.push({
    index: 14,
    cells: [
      cellStr('A14', 'Цена 1 м² до корректировок, ₽/м²', 3),
      cellStr('B14', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}14`, `${c}12/${c}13`, audits[i].rawPricePerSqm, 5);
      }),
    ],
  });

  // Строка 15: Поправка на торг (=$B$8)
  rows.push({
    index: 15,
    cells: [
      cellStr('A15', 'Корректировка на торг, %', 3),
      cellStr('B15', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}15`, '$B$8', audits[i].tradeAdj / 100, 7);
      }),
    ],
  });

  // Строка 16: Цена после торга (=C14*(1+C15))
  rows.push({
    index: 16,
    cells: [
      cellStr('A16', 'Цена 1 м² после торга, ₽/м²', 3),
      cellStr('B16', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}16`, `${c}14*(1+${c}15)`, audits[i].pTrade, 5);
      }),
    ],
  });

  // Строка 17: Поправка на отделку
  rows.push({
    index: 17,
    cells: [
      cellStr('A17', 'Корректировка на отделку, %', 3),
      cellStr('B17', o.finish || '—', 4),
      ...selected.map((_, i) => cellNum(`${colLetter(3 + i)}17`, audits[i].finishAdj / 100, 7)),
    ],
  });

  // Строка 18: Цена после отделки
  rows.push({
    index: 18,
    cells: [
      cellStr('A18', 'Цена 1 м² после отделки, ₽/м²', 3),
      cellStr('B18', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}18`, `${c}16*(1+${c}17)`, audits[i].pFinish, 5);
      }),
    ],
  });

  // Строка 19: Поправка на материал стен
  rows.push({
    index: 19,
    cells: [
      cellStr('A19', 'Корректировка на материал стен, %', 3),
      cellStr('B19', o.wallMaterial || '—', 4),
      ...selected.map((_, i) => cellNum(`${colLetter(3 + i)}19`, audits[i].wallAdj / 100, 7)),
    ],
  });

  // Строка 20: Цена после стен
  rows.push({
    index: 20,
    cells: [
      cellStr('A20', 'Цена 1 м² после стен, ₽/м²', 3),
      cellStr('B20', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}20`, `${c}18*(1+${c}19)`, audits[i].pWall, 5);
      }),
    ],
  });

  // Строка 21: Поправка на этаж
  rows.push({
    index: 21,
    cells: [
      cellStr('A21', 'Корректировка на этаж, %', 3),
      cellStr('B21', `${o.floor || '—'}/${o.totalFloors || '—'}`, 4),
      ...selected.map((_, i) => cellNum(`${colLetter(3 + i)}21`, audits[i].floorAdj / 100, 7)),
    ],
  });

  // Строка 22: Цена после этажа
  rows.push({
    index: 22,
    cells: [
      cellStr('A22', 'Цена 1 м² после этажа, ₽/м²', 3),
      cellStr('B22', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}22`, `${c}20*(1+${c}21)`, audits[i].pFloor, 5);
      }),
    ],
  });

  // Строка 23: Поправка на масштаб площади (живая формула Лейфера)
  rows.push({
    index: 23,
    cells: [
      cellStr('A23', 'Корректировка на масштаб площади (Лейфер), %', 3),
      cellStr('B23', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}23`, `(${c}13/$B$5)^0.1-1`, audits[i].areaAdj / 100, 7);
      }),
    ],
  });

  // Строка 24: Итоговая скорректированная цена 1 м²
  rows.push({
    index: 24,
    cells: [
      cellStr('A24', 'Скорректированная цена 1 м², ₽/м²', 11),
      cellStr('B24', '—', 11),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}24`, `ROUND(${c}22*(1+${c}23),0)`, audits[i].priceAfterArea, 8);
      }),
    ],
  });

  // Строка 25: Количество ненулевых корректировок Ki
  rows.push({
    index: 25,
    cells: [
      cellStr('A25', 'Количество корректировок (Ki)', 3),
      cellStr('B25', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        const kiFormula = `IF(ABS(${c}15)>0.00001,1,0)+IF(ABS(${c}17)>0.00001,1,0)+IF(ABS(${c}19)>0.00001,1,0)+IF(ABS(${c}21)>0.00001,1,0)+IF(ABS(${c}23)>0.00001,1,0)`;
        return cellFormula(`${c}25`, kiFormula, audits[i].correctionsCount, 10);
      }),
    ],
  });

  const firstAnCol = 'C';
  const lastAnCol = selected.length ? colLetter(2 + selected.length) : 'C';

  // Строка 26: Весовой коэффициент Wi
  rows.push({
    index: 26,
    cells: [
      cellStr('A26', 'Весовой коэффициент (Wi)', 3),
      cellStr('B26', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        const wFormula = selected.length === 1
          ? '1'
          : `IF(SUM($${firstAnCol}$25:$${lastAnCol}$25)=0,1/${selected.length},(SUM($${firstAnCol}$25:$${lastAnCol}$25)-${c}25)/(SUM($${firstAnCol}$25:$${lastAnCol}$25)*(${selected.length}-1)))`;
        return cellFormula(`${c}26`, wFormula, audits[i].weight, 7);
      }),
    ],
  });

  // Строка 27: Взвешенная цена 1 м² (=C24*C26)
  rows.push({
    index: 27,
    cells: [
      cellStr('A27', 'Взвешенный вклад, ₽/м²', 3),
      cellStr('B27', '—', 4),
      ...selected.map((_, i) => {
        const c = colLetter(3 + i);
        return cellFormula(`${c}27`, `${c}24*${c}26`, audits[i].priceAfterArea * audits[i].weight, 5);
      }),
    ],
  });

  // Блок итогов (строки 29–32)
  if (selected.length > 0) {
    rows.push({
      index: 29,
      height: 22,
      cells: [
        cellStr('A29', 'Средневзвешенная цена 1 м²', 11),
        cellFormula('B29', `ROUND(SUM(${firstAnCol}27:${lastAnCol}27),0)`, res.pricePerSqm || 0, 8),
      ],
    });

    const vFormula = selected.length >= 2
      ? `STDEV(${firstAnCol}24:${lastAnCol}24)/AVERAGE(${firstAnCol}24:${lastAnCol}24)`
      : '0';
    rows.push({
      index: 30,
      height: 22,
      cells: [
        cellStr('A30', 'Коэффициент вариации (V)', 11),
        cellFormula('B30', vFormula, (res.variationPct || 0) / 100, 9),
        cellFormula(
          'C30',
          'IF(B30<=0.33,"Соответствует ФСО №7 (≤33%)","Превышение ФСО №7 (>33%)")',
          (res.variationPct || 0) <= 33 ? 'Соответствует ФСО №7 (≤33%)' : 'Превышение ФСО №7 (>33%)',
          4
        ),
      ],
    });
    if (totalCols > 3) merges.push(`C30:${lastCol}30`);

    rows.push({
      index: 31,
      height: 24,
      cells: [
        cellStr('A31', 'ИТОГОВАЯ РЫНОЧНАЯ СТОИМОСТЬ (100% доля, округление до тыс.)', 11),
        cellFormula('B31', 'ROUND(B29*$B$5,-3)', res.total || 0, 8),
      ],
    });

    // Блок долей собственности
    const shares = Array.isArray(o.shares) && o.shares.length
      ? o.shares
      : [{ holder: o.client || 'Собственник', num: 1, den: 1 }];

    rows.push({
      index: 33,
      height: 22,
      cells: [
        cellStr('A33', 'Расчёт стоимости долей собственности', 11),
        cellStr('B33', 'Числитель', 2),
        cellStr('C33', 'Знаменатель', 2),
        cellStr('D33', 'Доля, %', 2),
        cellStr('E33', 'Стоимость доли, ₽', 2),
      ],
    });

    shares.forEach((sh, idx) => {
      const rIdx = 34 + idx;
      const num = Number(sh.num) || 1;
      const den = Number(sh.den) || 1;
      const frac = den > 0 ? num / den : 0;
      const shareVal = Math.round(((res.total || 0) * frac) / 1000) * 1000;
      rows.push({
        index: rIdx,
        cells: [
          cellStr(`A${rIdx}`, sh.holder || `Правообладатель ${idx + 1}`, 4),
          cellNum(`B${rIdx}`, num, 10),
          cellNum(`C${rIdx}`, den, 10),
          cellFormula(`D${rIdx}`, `B${rIdx}/C${rIdx}`, frac, 7),
          cellFormula(`E${rIdx}`, `ROUND($B$31*D${rIdx},-3)`, shareVal, 5),
        ],
      });
    });
  }

  const colWidths = [42, 22, ...selected.map(() => 22)];
  while (colWidths.length < 5) colWidths.push(18);
  return buildWorksheetXml({ rows, colWidths, merges });
}

function buildMarketSheet(objectData, analogs) {
  const list = Array.isArray(analogs) ? analogs : [];
  const stats = calculatePrimaryMarketStats(list);
  const rows = [];
  const merges = ['A1:K1'];

  rows.push({
    index: 1,
    height: 24,
    cells: [cellStr('A1', `Первичная выборка рынка (Таблицы 15 и 16) — Дело № ${objectData?.reportNumber || '—'}`, 1)],
  });

  const headers = [
    '№', 'Статус', 'Адрес', 'Площадь, м²', 'Этаж', 'Цена, ₽',
    'Цена 1 м², ₽/м²', 'Материал стен', 'Отделка', 'Источник', 'Ссылка',
  ];
  rows.push({
    index: 3,
    height: 24,
    cells: headers.map((h, i) => cellStr(`${colLetter(i + 1)}3`, h, 2)),
  });

  list.forEach((a, idx) => {
    const rIdx = 4 + idx;
    const area = Number(a.area) || 1;
    const price = Number(a.price) || 0;
    rows.push({
      index: rIdx,
      cells: [
        cellNum(`A${rIdx}`, idx + 1, 10),
        cellStr(`B${rIdx}`, a.selected ? 'В расчёте' : 'Первичная', 4),
        cellStr(`C${rIdx}`, a.address || '—', 4),
        cellNum(`D${rIdx}`, area, 6),
        cellStr(`E${rIdx}`, `${a.floor || '—'}/${a.totalFloors || '—'}`, 4),
        cellNum(`F${rIdx}`, price, 5),
        cellFormula(`G${rIdx}`, `ROUND(F${rIdx}/D${rIdx},0)`, Math.round(price / area), 5),
        cellStr(`H${rIdx}`, a.wallMaterial || 'панель', 4),
        cellStr(`I${rIdx}`, a.finish || '—', 4),
        cellStr(`J${rIdx}`, a.source || '—', 4),
        cellStr(`K${rIdx}`, a.url || '', 4),
      ],
    });
  });

  if (list.length > 0) {
    const lastDataRow = 3 + list.length;
    const t16Start = lastDataRow + 2;
    rows.push({
      index: t16Start,
      height: 22,
      cells: [
        cellStr(`A${t16Start}`, 'Таблица 16 — Статистика выборки рынка', 11),
        cellStr(`B${t16Start}`, 'Площадь, м²', 2),
        cellStr(`C${t16Start}`, 'Цена, ₽', 2),
        cellStr(`D${t16Start}`, 'Цена 1 м², ₽/м²', 2),
      ],
    });
    rows.push({
      index: t16Start + 1,
      cells: [
        cellStr(`A${t16Start + 1}`, 'Минимум', 3),
        cellFormula(`B${t16Start + 1}`, `MIN(D4:D${lastDataRow})`, stats.minArea, 6),
        cellFormula(`C${t16Start + 1}`, `MIN(F4:F${lastDataRow})`, stats.minPrice, 5),
        cellFormula(`D${t16Start + 1}`, `MIN(G4:G${lastDataRow})`, stats.minPSqm, 5),
      ],
    });
    rows.push({
      index: t16Start + 2,
      cells: [
        cellStr(`A${t16Start + 2}`, 'Максимум', 3),
        cellFormula(`B${t16Start + 2}`, `MAX(D4:D${lastDataRow})`, stats.maxArea, 6),
        cellFormula(`C${t16Start + 2}`, `MAX(F4:F${lastDataRow})`, stats.maxPrice, 5),
        cellFormula(`D${t16Start + 2}`, `MAX(G4:G${lastDataRow})`, stats.maxPSqm, 5),
      ],
    });
    rows.push({
      index: t16Start + 3,
      cells: [
        cellStr(`A${t16Start + 3}`, 'Среднее', 3),
        cellFormula(`B${t16Start + 3}`, `AVERAGE(D4:D${lastDataRow})`, stats.meanArea || 0, 6),
        cellFormula(`C${t16Start + 3}`, `AVERAGE(F4:F${lastDataRow})`, stats.meanPrice || 0, 5),
        cellFormula(`D${t16Start + 3}`, `AVERAGE(G4:G${lastDataRow})`, stats.meanPSqm, 5),
      ],
    });
    rows.push({
      index: t16Start + 4,
      cells: [
        cellStr(`A${t16Start + 4}`, 'Медиана', 3),
        cellFormula(`B${t16Start + 4}`, `MEDIAN(D4:D${lastDataRow})`, stats.medianArea, 6),
        cellFormula(`C${t16Start + 4}`, `MEDIAN(F4:F${lastDataRow})`, stats.medianPrice, 5),
        cellFormula(`D${t16Start + 4}`, `MEDIAN(G4:G${lastDataRow})`, stats.medianPSqm, 5),
      ],
    });
    if (list.length >= 2) {
      rows.push({
        index: t16Start + 5,
        cells: [
          cellStr(`A${t16Start + 5}`, 'Коэффициент вариации (V)', 3),
          cellStr(`B${t16Start + 5}`, '—', 4),
          cellStr(`C${t16Start + 5}`, '—', 4),
          cellFormula(`D${t16Start + 5}`, `STDEV(G4:G${lastDataRow})/AVERAGE(G4:G${lastDataRow})`, (stats.variationPct || 0) / 100, 9),
        ],
      });
    }
  }

  return buildWorksheetXml({
    rows,
    colWidths: [6, 14, 42, 14, 10, 16, 16, 14, 14, 14, 38],
    merges,
  });
}

function buildSummarySheet(caseItem, objectData, res, quality) {
  const o = objectData || {};
  const rows = [];
  const pairs = [
    ['Дело / Отчёт №', o.reportNumber || caseItem?.number || '—'],
    ['Статус дела', caseItem?.status || '—'],
    ['Компания', o.company || 'ООО «РосОценка»'],
    ['Оценщик', o.appraiser || '—'],
    ['Заказчик', o.client || '—'],
    ['Дата оценки', o.valuationDate || '—'],
    ['Дата составления отчёта', o.reportDate || '—'],
    ['Адрес объекта', o.address || '—'],
    ['Кадастровый номер', o.cadastralNumber || '—'],
    ['Площадь / Комнат / Этаж', `${o.area || '—'} м² / ${o.rooms || '—'}-комн. / ${o.floor || '—'} из ${o.totalFloors || '—'}`],
    ['Итоговая рыночная стоимость (100%)', `${Math.round(res.total || 0).toLocaleString('ru-RU')} ₽`],
    ['Средневзвешенная цена 1 м²', `${Math.round(res.pricePerSqm || 0).toLocaleString('ru-RU')} ₽/м²`],
    ['Коэффициент вариации V', `${Number(res.variationPct || 0).toFixed(2)}%`],
    ['Проверка ФСО', `${quality.passedCount} из ${quality.totalChecks} (${quality.canMarkReady ? 'Готово к выпуску' : 'Требует проверки'})`],
  ];

  rows.push({
    index: 1,
    height: 24,
    cells: [cellStr('A1', `Сводка по делу № ${o.reportNumber || '—'}`, 1)],
  });

  pairs.forEach(([k, v], i) => {
    const rIdx = 3 + i;
    rows.push({
      index: rIdx,
      cells: [cellStr(`A${rIdx}`, k, 3), cellStr(`B${rIdx}`, v, 4)],
    });
  });

  return buildWorksheetXml({
    rows,
    colWidths: [36, 56],
    merges: ['A1:B1'],
  });
}

/**
 * Генерирует полноценный файл Excel (.xlsx) с живыми формулами.
 * В браузере (если skipDownload !== true) сразу запускает скачивание и возвращает Blob.
 * В Node возвращает Buffer.
 */
export async function exportCalculationExcel(objectData, analogs, options = {}) {
  const o = objectData || {};
  const list = Array.isArray(analogs) ? analogs : [];
  const res = calculateValuation(o, list, o.tradeAdjustment);
  const caseStub = options.caseItem || { number: o.reportNumber, objectData: o, analogs: list };
  const quality = evaluateCaseQuality(caseStub, res, options.appraiserProfile || null);

  const zip = new JSZip();

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`);

  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);

  zip.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Сравнительный подход" sheetId="1" r:id="rId1"/>
    <sheet name="Выборка рынка (Табл. 15-16)" sheetId="2" r:id="rId2"/>
    <sheet name="Сводка и ФСО" sheetId="3" r:id="rId3"/>
  </sheets>
</workbook>`);

  zip.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`);

  zip.file('xl/styles.xml', buildStylesXml());
  zip.file('xl/worksheets/sheet1.xml', buildComparativeSheet(o, list, res));
  zip.file('xl/worksheets/sheet2.xml', buildMarketSheet(o, list));
  zip.file('xl/worksheets/sheet3.xml', buildSummarySheet(caseStub, o, res, quality));

  const safeNum = String(o.reportNumber || 'без_номера').replace(/[^\wа-яА-ЯёЁ-]/g, '_');
  const fileName = `Расчет_Лейфера_№_${safeNum}.xlsx`;

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const blob = await zip.generateAsync({ type: 'blob' });
    if (!options.skipDownload) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    return blob;
  }
  return await zip.generateAsync({ type: 'nodebuffer' });
}
