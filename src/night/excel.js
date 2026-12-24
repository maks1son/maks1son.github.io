import { pendingTradeDecision, tradeDecisionMessage } from "./trade-decision.js";
import { documentCopyStatus, documentLabel } from "./document-label.js";
import { printCalculation, printMaterials } from "./calc17/export-print.js";
import { reportView, reportAttachments, requireExportable, permittedDocument, quantity, partialShareTitle } from "./calc17/export-data.js";
import { calcSheets, calcExcelStyles } from "./calc17/export-excel.js";
import { objectCardReport, objectPrintRows, objectSheetRows } from "./object-card-report.js";
import { legacySourceNote } from "./legacy-source-note.js";
import { numberedSelection } from "./release-snapshot.js";
import { outputSigner } from "./signer-output.js";
import { validDay } from "./orders-time.js";
import { calculateAnalogAudit as Os, calculateValuation as xe } from "../model.js";
import { da, pe, er, Ae, We, Ls } from "./common.js";
import { evaluateCaseQuality } from "./quality.js";
import { calculatePrimaryMarketStats } from "./market.js";
import { br, Ia } from "./listings.js";
import { de, ii, oi } from "./storage.js";
import { Ko, So, Jo } from "./queue.js";
import { av, zl, exportApartmentReport } from "./word.js";

const To = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
  pv = "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  q1 = "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  qR = "http://schemas.openxmlformats.org/package/2006/relationships";
function ds(t) {
  return String(t ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff\ud800-\udfff]/gu, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function be(t) {
  if (!Number.isInteger(t) || t < 1 || t > 16384) throw new RangeError("Число столбцов превышает формат Excel.");
  let e = "";
  for (; t > 0; t = Math.floor((t - 1) / 26)) e = String.fromCharCode(65 + (t - 1) % 26) + e;
  return e;
}
function Na(t, e = 4) {
  return '<c r="' + t + '" s="' + e + '"/>';
}
function Ht(t, e, a = 4) {
  if (e == null || e === "") return Na(t, a);
  const n = String(e);
  if (n.length > 32767) throw new Error("В ячейке " + t + " больше 32 767 знаков. Сократите текст перед выгрузкой.");
  const r = ds(n).replace(/_x([\da-f]{4})_/ig, "_x005F_x$1_");
  return '<c r="' + t + '" t="inlineStr" s="' + a + '"><is><t xml:space="preserve">' + r + "</t></is></c>";
}
function ue(t, e, a = 10) {
  return e == null || typeof e == "boolean" || String(e).trim() === "" || !Number.isFinite(Number(e)) ? Na(t, a) : '<c r="' + t + '" s="' + a + '"><v>' + Number(e) + "</v></c>";
}
function we(t, e, a, n = 5) {
  if (a == null || typeof a == "number" && !Number.isFinite(a)) return Na(t, n);
  const r = typeof a == "string" ? ' t="str"' : "";
  return '<c r="' + t + '"' + r + ' s="' + n + '"><f>' + ds(e) + "</f><v>" + ds(a) + "</v></c>";
}
function Tn(t, e) {
  if (typeof e != "string" || !e.trim()) return Na(t, 12);
  const a = e.trim().replace(/^(\d\d)\.(\d\d)\.(\d{4})$/, "$3-$2-$1");
  if (!/^\d{4}-\d\d-\d\d$/.test(a)) return Ht(t, e);
  const n = Date.parse(a + "T00:00:00Z");
  if (a < "1900-01-01" || !Number.isFinite(n) || new Date(n).toISOString().slice(0, 10) !== a) return Ht(t, e);
  const r = a < "1900-03-01" ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  return ue(t, (n - r) / 864e5, 12);
}
function Xe(t, e, a = 23) {
  const n = Math.max(6, Math.floor(e * .78));
  let r = 0;
  for (const s of String(t ?? "").split(/\r?\n/)) {
    let i = 0;
    for (const c of s.split(/\s+/)) i && i + 1 + c.length > n && (r++, i = 0), i += c.length + (i ? 1 : 0), i > n && (r += Math.floor((i - 1) / n), i = (i - 1) % n + 1);
    r++;
  }
  return Math.min(405, Math.max(a, r * 15 + 7));
}
function UR(t, e) {
  const a = be(t + 1) + (e + 1),
    n = t && e ? "bottomRight" : t ? "topRight" : "bottomLeft";
  return '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane' + ((t ? ' xSplit="' + t + '"' : "") + (e ? ' ySplit="' + e + '"' : "")) + ' topLeftCell="' + a + '" activePane="' + n + '" state="frozen"/><selection pane="' + n + '" activeCell="' + a + '" sqref="' + a + '"/></sheetView></sheetViews>';
}
function zn({
  rows: t,
  colWidths: e,
  merges: a = [],
  frozen: n = 1,
  fixed: r = 0,
  repeat: s = n,
  landscape: i = !0,
  large: c = !1,
  onePage: l = !1,
  hyperlinks: d = [],
  filter: p = ""
}) {
  const u = e.map((b, v) => '<col min="' + (v + 1) + '" max="' + (v + 1) + '" width="' + b + '" customWidth="1"/>').join(""),
    m = t.map(({
      index: b,
      height: v,
      cells: M
    }) => '<row r="' + b + '" ht="' + (v || 22) + '" customHeight="1">' + M.join("") + "</row>").join(""),
    h = a.length ? '<mergeCells count="' + a.length + '">' + a.map(b => '<mergeCell ref="' + b + '"/>').join("") + "</mergeCells>" : "",
    f = d.map((b, v) => '<hyperlink ref="' + b.ref + '" r:id="rId' + (v + 1) + '"/>').join("");
  return {
    xml: To + '<worksheet xmlns="' + pv + '" xmlns:r="' + q1 + '"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:' + be(e.length) + t.at(-1).index + '"/>' + UR(r, n) + '<sheetFormatPr defaultRowHeight="22"/><cols>' + u + "</cols><sheetData>" + m + "</sheetData>" + (p ? '<autoFilter ref="' + p + '"/>' : "") + h + (f ? "<hyperlinks>" + f + "</hyperlinks>" : "") + '<printOptions horizontalCentered="1"/><pageMargins left="0.28" right="0.28" top="0.42" bottom="0.45" header="0.18" footer="0.2"/><pageSetup orientation="' + (i ? "landscape" : "portrait") + '" paperSize="' + (c ? 8 : 9) + '" fitToWidth="1" fitToHeight="' + (l ? 1 : 0) + '"/><headerFooter><oddFooter>&amp;LРусОценка · для внутренней работы&amp;C&amp;A&amp;R&amp;P / &amp;N</oddFooter></headerFooter></worksheet>',
    hyperlinks: d,
    repeat: s
  };
}
const zi = (t, e, a, n = !1) => '<Relationship Id="rId' + t + '" Type="' + q1 + "/" + e + '" Target="' + ds(a) + '"' + (n ? ' TargetMode="External"' : "") + "/>",
  Gc = t => To + '<Relationships xmlns="' + qR + '">' + t + "</Relationships>",
  WR = "application/vnd.openxmlformats-officedocument.spreadsheetml.",
  Kc = (t, e) => '<Override PartName="/xl/' + t + '" ContentType="' + WR + e + '+xml"/>';
function ZR(t, e, draft = false, calc17 = false) {
  let a = "",
    n = "",
    r = "",
    s = "";
  e.forEach(({
    name: i,
    xml: c,
    hyperlinks: l,
    repeat: d
  }, p) => {
    const u = "worksheets/sheet" + (p + 1) + ".xml";
    if (draft) c = c.replace('<t xml:space="preserve">', '$&ПРОЕКТ (ЧЕРНОВИК) · ')
      .replace("<oddFooter>&amp;L","<oddFooter>&amp;LПРОЕКТ · ");
    if (a += '<sheet name="' + ds(i) + '" sheetId="' + (p + 1) + '" r:id="rId' + (p + 1) + '"/>', d && (n += '<definedName name="_xlnm.Print_Titles" localSheetId="' + p + '">' + ds("'" + i.replaceAll("'", "''") + "'!$1:$" + d) + "</definedName>"), r += zi(p + 1, "worksheet", u), s += Kc(u, "worksheet"), t.file("xl/" + u, c), l.length) {
      const m = l.map((h, f) => zi(f + 1, "hyperlink", h.url, !0)).join("");
      t.file("xl/worksheets/_rels/sheet" + (p + 1) + ".xml.rels", Gc(m));
    }
  }), t.file("[Content_Types].xml", To + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' + Kc("workbook.xml", "sheet.main") + Kc("styles.xml", "styles") + s + "</Types>"), t.file("_rels/.rels", Gc(zi(1, "officeDocument", "xl/workbook.xml"))), t.file("xl/workbook.xml", To + '<workbook xmlns="' + pv + '" xmlns:r="' + q1 + '"><bookViews><workbookView' + (calc17 ? ' activeTab="8"' : '') + '/></bookViews><sheets>' + a + "</sheets><definedNames>" + n + '</definedNames><calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1"/></workbook>'), t.file("xl/_rels/workbook.xml.rels", Gc(r + zi(e.length + 1, "styles", "styles.xml"))), t.file("xl/styles.xml", calc17 ? calcExcelStyles(GR()) : GR());
}
function GR() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="7">
    <numFmt numFmtId="164" formatCode="#,##0&quot; ₽&quot;"/>
    <numFmt numFmtId="165" formatCode="#,##0.0##"/>
    <numFmt numFmtId="166" formatCode="0.00%"/>
    <numFmt numFmtId="167" formatCode="#,##0"/>
    <numFmt numFmtId="168" formatCode="dd.mm.yyyy"/>
    <numFmt numFmtId="169" formatCode="#,##0.00&quot; ₽&quot;"/>
    <numFmt numFmtId="170" formatCode="0.00##%"/>
  </numFmts>
  <fonts count="7">
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="13"/><name val="Calibri"/><color rgb="FF1E3A8A"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="10"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF1D4ED8"/></font>
    <font><u/><sz val="10"/><name val="Calibri"/><color rgb="FF164CC1"/></font>
    <font><sz val="10"/><name val="Calibri"/><color rgb="FF405778"/></font>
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
  <cellXfs count="18">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="4" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="169" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="170" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="6" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}
const za = (t, e, a = 23) => ({
    index: t,
    cells: e,
    height: a
  }),
  ia = (t, e, a, n) => we(t, "'Сравнительный подход'!" + e, a, n),
  hs = (t, e) => za(t, e.map((a, n) => Ht(be(n + 1) + t, a, 2)), 34),
  _s = (t, e = "") => t == null || t === "" ? "не указано" : t + e,
  ku = t => typeof t == "string" ? t.replace(/^(\d{4}-\d\d-\d\d)T.+$/, "$1") : t;
function mi(t, e, a, n) {
  const r = be(n);
  return {
    rows: [za(1, [Ht("A1", t + (a.reportNumber ? " · № " + a.reportNumber : ""), 1)], 30), za(2, [Ht("A2", e, 16)], 32)],
    merges: ["A1:" + r + "1", "A2:" + r + "2"]
  };
}
function uv(t, e, a) {
  if (!(t.area > 0 && t.price > 0) || !String(t.address ?? "").trim()) return Na(e);
  const n = Ia({
    url: t.url
  });
  if (!n.url || !n.sourceKey) return Na(e);
  a.push({
    ref: e,
    url: n.url
  });
  const r = n.sourceKey.match(/(\d+)$/)?.[1];
  return Ht(e, n.source + (r ? " · " + r : ""), 13);
}
function KR(t) {
  const card = objectCardReport(t);
  const values = {...t, wallMaterial:card.wallMaterial, floor:card.floor, rooms:card.layout === "apartment" ? card.roomCount : card.rooms};
  const e = mi("Объект оценки", "Сведения из карточки. Пустая ячейка означает, что значение не указано.", t, 2),
    a = [["Номер отчёта", "reportNumber"], ["Адрес", "address"], ["Кадастровый номер", "cadastralNumber"], ["Дата оценки", "valuationDate", Tn], ["Дата отчёта", "reportDate", Tn], ["Дата выписки ЕГРН", "egrnDate", Tn], ["Дата осмотра", "inspectionDate", Tn], ["Общая площадь, м²", "area", ue, 6], ["Жилая площадь, м²", "livingArea", ue, 6], ["Планировка / комнаты", "rooms", card.layout === "apartment" ? ue : Ht], ["Этаж", "floor", card.floor === String(t.floor) ? ue : Ht], ["Этажей в доме", "totalFloors", ue], ["Год постройки", "buildYear", /^\d{4}$/.test(t.buildYear) ? ue : Ht], ["Материал стен", "wallMaterial"], ["Состояние", "condition"], ["Отделка", "finish"], ["Цель оценки", "purpose"]];
  return e.rows.push(hs(3, ["Показатель", "Значение"])), a.forEach(([n, r, s = Ht, i], c) => {
    const l = c + 4;
    e.rows.push(za(l, [Ht("A" + l, n, 3), s("B" + l, values[r], i)], Xe(values[r], 62)));
  }), objectSheetRows(t, card).forEach(([label, text], index) => {
    const row = a.length + index + 4;
    e.rows.push(za(row, [Ht("A" + row, label, 3), Ht("B" + row, text)], Math.max(Xe(label, 31), Xe(text, 62))));
  }), zn({
    ...e,
    colWidths: [31, 62],
    landscape: !1,
    frozen: 3
  });
}
function JR(t, e, a) {
  const n = mi("Выбранные аналоги", "В расчёте только выбранные предложения. Ссылка открывает исходное объявление, если адрес проверен.", t, 10),
    r = [];
  return n.rows.push(hs(3, ["№", "Адрес", "Предложение, ₽", "Площадь, м²", "До поправок, ₽/м²", "После поправок, ₽/м²", "Вес", "Публикация", "Фиксация", "Объявление"])), e.forEach((s, i) => {
    const c = i + 4,
      l = be(i + 3),
      d = a.rows[i],
      p = s.librarySnapshot && s.url === s.librarySnapshot.url ? s.librarySnapshot : null;
    n.rows.push(za(c, [ue("A" + c, s.documentOrdinal, 17), Ht("B" + c, s.address), ia("C" + c, l + "12", s.price, 5), ia("D" + c, l + "13", s.area, 6), ia("E" + c, l + "14", d.rawPricePerSqm, 14), ia("F" + c, l + "24", d.finalAdjustedPrice, 8), ia("G" + c, l + "26", d.weight, 7), Tn("H" + c, ku(s.publishedAt || s.published || p?.publishedAt)), Tn("I" + c, ku(s.observedAt || p?.observedAt)), uv(s, "J" + c, r)], Math.max(Xe(s.address, 42), 40)));
  }), zn({
    ...n,
    colWidths: [7, 42, 19, 14, 19, 20, 12, 16, 16, 23],
    frozen: 3,
    fixed: 2,
    hyperlinks: r
  });
}
function YR(t, e, a) {
  const n = mi("Поправки и основания", "После каждого шага показана цена одного квадратного метра. Промежуточные значения не округляются для следующего шага.", t, 7);
  n.rows.push(hs(3, ["Аналог", "Поправка", "Значение", "Источник", "Основание", "До, ₽/м²", "После, ₽/м²"]));
  const s = [["Торг", "tradeAdjustment", 15, "Условие продажи", "rawPricePerSqm", "pTrade"], ["Отделка", "finishAdj", 17, i => _s(i.finish), "pTrade", "pFinish"], ["Материал стен", "wallAdj", 19, i => _s(i.wallMaterial), "pFinish", "pWall"], ["Этаж", "floorAdj", 21, i => _s(i.floor) + " из " + _s(i.totalFloors), "pWall", "pFloor"], ["Площадь", "areaAdj", 23, i => _s(i.area, " м²"), "pFloor", "priceAfterArea"]];
  return e.forEach((i, c) => {
    const l = be(c + 3),
      d = a.rows[c];
    s.forEach(([p, u, m, h, f, g], b) => {
      const v = 4 + c * s.length + b,
        M = b === 0 ? t.tradeAdjustment == null ? "По умолчанию" : "Настройка дела" : Number.isFinite(i[u]) ? "Вручную · оценщик" : b === 4 ? "Степенная формула" : "Прежний расчёт",
        k = typeof h == "function" ? "Объект: " + h(t) + " · аналог: " + h(i) : h;
      n.rows.push(za(v, [ue("A" + v, i.documentOrdinal, 17), Ht("B" + v, p, 3), ia("C" + v, l + m, d[u] / 100, 15), Ht("D" + v, M, 17), Ht("E" + v, k), ia("F" + v, l + (m - 1), d.audit[f], 14), ia("G" + v, l + (m + 1), d.audit[g], b === 4 ? 8 : 14)], Xe(k, 42, 33)));
    });
  }), zn({
    ...n,
    colWidths: [10, 22, 14, 27, 42, 21, 21],
    frozen: 3,
    fixed: 2,
    landscape: !1,
    large: !0,
    onePage: e.length <= 5
  });
}
function XR(t, e) {
  const a = mi("Итоги и доли", "Полная стоимость и каждая доля округляются независимо. Поэтому сумма округлённых долей может отличаться от итога.", t, 6);
  return [["Выбрано аналогов", ue("C3", e.selectedCount)], ["Цена за м²", ia("C4", "B29", e.pricePerSqm, 8)], ["Разброс цен (V)", ia("C5", "B30", e.variationCoeff == null ? null : e.variationCoeff / 100, 9)], ["Полная стоимость", ia("C6", "B31", e.total, 8)]].forEach(([r, s], i) => {
    const c = i + 3;
    a.rows.push(za(c, [Ht("A" + c, r, 3), s], 26)), a.merges.push("A" + c + ":B" + c);
  }), a.rows.push(hs(8, ["Правообладатель", "Числитель", "Знаменатель", "Доля", "До округления, ₽", "Стоимость доли, ₽"])), e.shares.forEach((r, s) => {
    const i = s + 9,
      c = s + 34,
      l = r.num > 0 && r.den > 0;
    a.rows.push(za(i, [Ht("A" + i, r.holder), ia("B" + i, "B" + c, r.num, 10), ia("C" + i, "C" + c, r.den, 10), ia("D" + i, "D" + c, l ? r.num / r.den : null, 7), we("E" + i, "ROUND($C$6*D" + i + ",0)", l ? r.nominal : null, 5), ia("F" + i, "E" + c, l ? r.rounded : null, 8)], Xe(r.holder, 40)));
  }), e.shares.length || (a.rows.push(za(9, [Ht("A9", "Доли в расчёте не указаны.", 16)])), a.merges.push("A9:F9")), zn({
    ...a,
    frozen: 8,
    repeat: 8,
    colWidths: [40, 13, 16, 15, 23, 23]
  });
}
function QR(t, e) {
  const a = mi("Сценарии", "Для внутреннего сравнения. Эти варианты не изменяют действующий расчёт.", t, 7);
  a.rows.push(hs(3, ["Вариант", "Аналогов", "Цена, ₽/м²", "Стоимость, ₽", "Разброс (V)", "Разница, ₽", "Разница, %"])), e.forEach((r, s) => {
    const i = s + 4;
    a.rows.push(za(i, [Ht("A" + i, r.name), ue("B" + i, r.count), ue("C" + i, r.unit, 5), ue("D" + i, r.total, 8), ue("E" + i, r.variation, 7), ue("F" + i, r.difference, 5), ue("G" + i, r.percent, 7)], Xe(r.name, 31)));
  });
  let n = 5 + e.length;
  return a.rows.push(hs(n++, ["Вариант", "Строка", "Параметр", "Было", "Стало", "Источник", ""])), a.merges.push("F" + (n - 1) + ":G" + (n - 1)), e.forEach(r => r.changes.forEach(s => {
    const i = (c, l) => typeof l == "number" ? ue(c, l / 100, 15) : Ht(c, l);
    a.rows.push(za(n, [Ht("A" + n, r.name), Ht("B" + n, s.title), Ht("C" + n, s.field), i("D" + n, s.before), i("E" + n, s.after), Ht("F" + n, s.source)], Math.max(Xe(r.name, 31), Xe(s.source, 48), 38))), a.merges.push("F" + n + ":G" + n), n++;
  })), zn({
    ...a,
    colWidths: [31, 17, 24, 22, 19, 25, 18],
    frozen: 3
  });
}
function tz(t, e, a, n = []) {
  const r = numberedSelection(e);
  return [{
    name: "Объект",
    ...KR(t)
  }, {
    name: "Аналоги",
    ...JR(t, r, a)
  }, {
    name: "Поправки",
    ...YR(t, r, a)
  }, {
    name: "Итоги и доли",
    ...XR(t, a)
  }, ...(n.length ? [{
    name: "Сценарии",
    ...QR(t, n)
  }] : [])];
}
const fv = Object.freeze([{
    key: "finishAdj",
    label: "Отделка"
  }, {
    key: "wallAdj",
    label: "Материал стен"
  }, {
    key: "floorAdj",
    label: "Этаж"
  }, {
    key: "areaAdj",
    label: "Площадь"
  }].map(Object.freeze)),
  U1 = new Set(fv.map(t => t.key)),
  ti = {
    ...Object.fromEntries(fv.map(({
      key: t,
      label: e
    }) => [t, e])),
    selected: "В расчёте",
    tradeAdjustment: "Торг",
    area: "Площадь, м²",
    floor: "Этаж",
    rooms: "Комнаты",
    totalFloors: "Этажей в доме",
    wallMaterial: "Материал стен",
    finish: "Отделка",
    valuationDate: "Дата оценки",
    price: "Цена предложения",
    address: "Адрес",
    url: "Ссылка",
    source: "Площадка",
    published: "Публикация",
    observedAt: "Фиксация",
    number: "Номер аналога"
  },
  mv = ["area", "floor", "totalFloors", "rooms"],
  gv = t => typeof t == "string" && /^[a-z0-9._:-]{1,140}$/i.test(t);
function gi(t) {
  if (!gv(t)) throw new Error("Проверьте идентификатор дела, аналога или варианта.");
  return t;
}
function vv(t) {
  const e = typeof t == "string" ? t.normalize("NFC").trim().replace(/\s+/g, " ") : "";
  if (!e || e.length > 64 || /[\p{Cc}\p{Cf}]/u.test(e)) throw new Error("Назовите вариант: от 1 до 64 знаков.");
  return e;
}
function bv(t, e) {
  const a = {};
  for (const n of e) {
    if (!Object.hasOwn(t, n) || t[n] === void 0) continue;
    const r = t[n];
    if (r !== null && !Number.isFinite(r)) throw new Error("Проверьте число в деле: «" + ti[n] + "».");
    a[n] = r;
  }
  return a;
}
function yv(t) {
  const e = String(t.wallMaterial || "").toLowerCase(),
    a = e.includes("монолит") ? "монолит" : e.includes("кирпич") ? "кирпич" : /панел|блок/u.test(e) ? "панель" : "",
    n = String(t.finish || "").trim().toLowerCase();
  return {
    wallMaterial: a,
    finish: ["черновая", "простая", "улучшенная", "дизайнерская"].includes(n) ? n : ""
  };
}
function ez(t, e) {
  const a = gi(t?.id);
  if (e.has(a)) throw new Error("В деле совпадают коды двух аналогов. Сначала проверьте список.");
  if (e.add(a), t.selected !== void 0 && typeof t.selected != "boolean") throw new Error("Проверьте отметку участия аналога в расчёте.");
  const {
    address: n,
    source: r,
    url: s,
    published: i,
    observedAt: c
  } = Ia(t);
  return {
    id: a,
    address: n,
    source: r,
    url: s,
    published: i,
    observedAt: c,
    ...bv(t, [...mv, "number", "price", ...U1]),
    ...yv(t),
    ...(t.selected === void 0 ? {} : {
      selected: t.selected
    })
  };
}
function Mr(t) {
  const e = gi(t?.id ?? t?.caseId),
    a = t.objectData;
  if (!a || typeof a != "object" || !Array.isArray(t.analogs)) throw new Error("Не найдены исходные данные для сравнения.");
  const n = new Set();
  return {
    caseId: e,
    objectData: {
      ...bv(a, [...mv, "tradeAdjustment"]),
      ...(a.requireTradeDecision === true ? {requireTradeDecision:true} : {}),
      ...yv(a),
      valuationDate: br(a.valuationDate)
    },
    analogs: t.analogs.map(r => ez(r, n))
  };
}
function ps(t, e) {
  return e === null ? t.objectData : t.analogs.find(a => a.id === e);
}
function W1(t, e) {
  if (!(t === null ? e === "tradeAdjustment" : gv(t) && (e === "selected" || U1.has(e)))) throw new Error("В варианте можно изменить только состав, торг и поправки.");
}
function Mv(t, e) {
  if (t === "selected") {
    if (typeof e != "boolean") throw new Error("Укажите, входит ли аналог в расчёт.");
    return e;
  }
  if (e === null && U1.has(t)) return null;
  let a = e;
  if (typeof e == "string") {
    const n = e.trim().replace(/^[−–]/u, "-").replace(",", ".");
    if (!n) throw new Error("Укажите поправку числом. Пустое поле не означает ноль.");
    a = /^[+-]?\d+(?:\.\d+)?$/.test(n) ? Number(n) : NaN;
  }
  if (!Number.isFinite(a)) throw new Error("Введите число, например −1,25 или 0.");
  if (t === "tradeAdjustment" && (a > 0 || a < -25)) throw new Error("Торг должен быть от −25 до 0 %.");
  return a === 0 ? 0 : a;
}
function kr(t, e) {
  const a = gi(t?.id),
    n = vv(t.name),
    r = new Map();
  if (t.changes !== void 0 && !Array.isArray(t.changes)) throw new Error("Не удалось прочитать изменения варианта.");
  for (const s of t.changes || []) {
    const {
      analogId: i,
      key: c
    } = s || {};
    W1(i, c);
    const l = ps(e, i);
    if (!l) throw new Error("В исходном варианте нет такого аналога.");
    const d = Mv(c, s.value),
      p = JSON.stringify([i, c]);
    l[c] === d ? r.delete(p) : r.set(p, {
      analogId: i,
      key: c,
      value: d
    });
  }
  return {
    id: a,
    name: n,
    changes: [...r.values()]
  };
}
function EU(t, e, a) {
  return kr({
    ...t,
    changes: [...(t.changes || []), e]
  }, a);
}
const az = new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 12
  }),
  wv = t => az.format(t).replace(/^-/u, "−"),
  nz = t => (t > 0 ? "+" : "") + wv(t) + " %",
  rz = {
    finishAdj: ["P₁", "P₂", "pTrade", "pFinish"],
    wallAdj: ["P₂", "P₃", "pFinish", "pWall"],
    floorAdj: ["P₃", "P₄", "pWall", "pFloor"],
    areaAdj: ["P₄", "P₅", "pFloor", "pArea"]
  };
function sz(t, e, a) {
  if (t === "selected") return e ? "Входит в выборку и расчёт весов." : "Исключён из выборки и расчёта весов.";
  const n = "(1 " + (e < 0 ? "− " : "+ ") + wv(Math.abs(e)) + " / 100)";
  if (t === "tradeAdjustment") return "P₁ = (цена / площадь) × " + n;
  const [r, s, i, c] = rz[t],
    l = s + " = " + r + " × " + n;
  return !a || !Number.isFinite(a[i]) || !Number.isFinite(a[c]) ? l : l + " ≈ " + er(a[c]);
}
function Au(t, e, a) {
  const n = e[a];
  if (a === "selected") return {
    value: n,
    effective: !!n,
    text: n ? "Включён" : "Исключён"
  };
  const r = a === "tradeAdjustment",
    s = Os(r ? {} : e, t, t.tradeAdjustment),
    i = r ? s.tradeAdj : s[a],
    c = !Number.isFinite(n),
    l = r && n === null ? "Торг не указан" : nz(i) + (c ? r ? " · по умолчанию" : " · по справочнику" : "");
  return {
    value: n,
    effective: i,
    text: l,
    auto: c,
    audit: e.area > 0 && e.price > 0 ? s : null
  };
}
function Z1(t, e, a, n) {
  W1(a, n);
  const r = ps(t, a),
    s = ps(e, a);
  if (!r || !s) throw new Error("В исходном варианте нет такого аналога.");
  const i = Au(t.objectData, r, n),
    c = Au(e.objectData, s, n),
    l = i.value !== c.value,
    d = l && Number.isFinite(c.value),
    p = n === "selected" ? "Состав выборки" : d ? "Ручная поправка оценщика" : c.auto ? n === "tradeAdjustment" ? "Настройка расчёта по умолчанию" : "Прежний расчёт · " + ti[n].toLowerCase() : "Значение в исходном деле";
  return {
    analogId: a,
    key: n,
    label: ti[n],
    value: c.value,
    effective: c.effective,
    text: c.text,
    baseValue: i.value,
    baseEffective: i.effective,
    baseText: i.text,
    manual: d,
    source: p,
    formula: sz(n, c.effective, c.audit),
    changed: l
  };
}
function Ho(t, e) {
  const a = {
      ...t.objectData
    },
    n = t.analogs.map(s => ({
      ...s
    })),
    r = new Map(n.map(s => [s.id, s]));
  for (const {
    analogId: s,
    key: i,
    value: c
  } of e) {
    const l = s === null ? a : r.get(s);
    l[i] = c;
  }
  return {
    objectData: a,
    analogs: n
  };
}
function _U(t, e, a, n) {
  const r = e ? Ho(t, kr(e, t).changes) : t;
  return Z1(t, r, a, n);
}
const iz = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 12
});
function Cu(t, e) {
  if (typeof t == "boolean") return t ? "Включён" : "Исключён";
  if (t == null || t === "") return e.endsWith("Adj") ? "По справочнику" : "Не указано";
  if (!Number.isFinite(t)) return String(t);
  const a = e === "price" ? " ₽" : e.endsWith("Adj") || e === "tradeAdjustment" ? " %" : "";
  return iz.format(t).replace(/^-/u, "−") + a;
}
function Hs(t, e, a, n, r = ti[e]) {
  return {
    analogId: t,
    key: e,
    label: r,
    before: a,
    after: n,
    beforeText: Cu(a, e),
    afterText: Cu(n, e)
  };
}
function xv(t, e) {
  return $v(Mr(t), Mr(e));
}
function $v(t, e) {
  if (t.caseId !== e.caseId) return [Hs(null, "caseId", "Исходное дело", "Другое дело", "Дело")];
  const a = [];
  function n(s, i, c) {
    for (const l of new Set([...Object.keys(i), ...Object.keys(c)])) l !== "number" && i[l] !== c[l] && a.push(Hs(s, l, i[l], c[l]));
  }
  n(null, t.objectData, e.objectData);
  const r = new Map(e.analogs.map(s => [s.id, s]));
  for (const s of t.analogs) r.has(s.id) ? n(s.id, s, r.get(s.id)) : a.push(Hs(s.id, "analog", s.address || "Был в деле", "Удалён", "Аналог")), r.delete(s.id);
  for (const s of r.values()) a.push(Hs(s.id, "analog", "Не было в деле", s.address || "Добавлен", "Новый аналог"));
  return a;
}
function _a(t, e = []) {
  return {
    ok: !1,
    reason: t,
    conflicts: e,
    changes: [],
    token: ""
  };
}
function G1(t) {
  if (t.adjustmentHistory == null) return [];
  if (!Array.isArray(t.adjustmentHistory)) throw new Error("Проверьте историю поправок дела.");
  return t.adjustmentHistory;
}
function Sv(t, e, {
  at: a,
  author: n
}, r, s, i) {
  const c = G1(t),
    l = e.map(p => {
      const {
          analogId: u,
          key: m,
          baseText: h,
          text: f
        } = p,
        g = t.analogs.findIndex(v => v.id === u);
      return (g < 0 ? "" : "Аналог № " + (t.analogs[g].number || g + 1) + ". ") + ti[m] + ": " + h + " → " + f;
    }),
    d = {
      date: a,
      author: typeof n == "string" ? n.trim() : "",
      title: r,
      changes: l,
      reason: s
    };
  i && (d.scenarioReceipt = i), t.adjustmentHistory = [d, ...c];
}
function Eu(t, e) {
  return Object.hasOwn(t, e) && t[e] !== void 0 ? {
    present: !0,
    value: t[e]
  } : {
    present: !1
  };
}
function kv(t, e, a) {
  a.present ? t[e] = a.value : delete t[e];
}
function oz(t, e, a, n) {
  const r = typeof n.basis == "string" ? n.basis.trim() : "";
  if (!r || r.length > 400) return _a("Укажите основание: от 1 до 400 знаков.");
  const s = gi(n.id ?? "apply_" + crypto.randomUUID());
  if (G1(t).some(p => p.scenarioReceipt?.id === s)) return _a("Такое применение уже есть в истории.");
  const i = new Date(n.at ?? Date.now()).toISOString(),
    c = structuredClone(t),
    l = a.map(({
      analogId: p,
      key: u,
      value: m
    }) => {
      const h = ps(c, p),
        f = Eu(h, u);
      return h[u] = m, {
        analogId: p,
        key: u,
        before: f,
        after: Eu(h, u)
      };
    }),
    d = {
      id: s,
      caseId: t.id,
      appliedAt: i,
      draftId: e.id,
      name: e.name,
      patch: l
    };
  return Sv(c, a, {
    ...n,
    at: i
  }, "Применён вариант «" + e.name + "»", r, d), {
    ok: !0,
    caseItem: c,
    receipt: d,
    changes: a,
    conflicts: []
  };
}
function Av(t) {
  return G1(t).find(e => e?.scenarioReceipt?.caseId === t.id && t.id && !e.scenarioReceipt.undoneAt)?.scenarioReceipt || null;
}
function cz(t, e) {
  const a = Av(t),
    n = () => {
      throw new Error("Не найдена действующая запись применения. Обновите дело.");
    };
  (!a || a.id !== gi(e) || a.caseId !== t.id || !Array.isArray(a.patch) || !a.patch.length) && n(), vv(a.name);
  const r = new Set();
  for (const {
    analogId: s,
    key: i,
    before: c,
    after: l
  } of a.patch) {
    W1(s, i);
    const d = JSON.stringify([s, i]);
    (r.has(d) || typeof c?.present != "boolean" || c.present !== Object.hasOwn(c, "value") || l?.present !== !0 || c.value === l.value) && n(), r.add(d), c.present && (i === "selected" ? typeof c.value != "boolean" : c.value !== null && !Number.isFinite(c.value)) && n(), Mv(i, l.value) !== l.value && n();
  }
  return a;
}
function lz(t, e) {
  const a = cz(t, e),
    n = Mr(t),
    r = structuredClone(n),
    s = [],
    i = [];
  for (const p of a.patch) {
    const {
        analogId: u,
        key: m,
        before: h,
        after: f
      } = p,
      g = ps(r, u);
    if (!g || !Object.hasOwn(g, m) || g[m] !== f.value) {
      s.push(Hs(u, m, f.value, g ? g[m] : "Аналог удалён"));
      continue;
    }
    kv(g, m, h), i.push(p);
  }
  if (!i.length) return _a("Все затронутые поля изменены или удалены. Отменять нечего.", s);
  const c = i.map(({
      analogId: p,
      key: u
    }) => ({
      ...Z1(n, r, p, u),
      manual: !1,
      source: "Значение до применения варианта"
    })),
    l = JSON.stringify(["undo", t.id, a.id, a.patch, s]);
  return {
    ok: !0,
    reason: s.length ? "Часть полей изменена позже. Они останутся без изменений." : "",
    changes: c,
    conflicts: s,
    token: l
  };
}
function dz(t, e) {
  try {
    return lz(t, e);
  } catch (a) {
    return _a(a.message);
  }
}
function IU(t, e, a = {}) {
  const n = dz(t, e);
  if (!n.ok) return n;
  if (a.token !== n.token) return _a("Данные изменились. Проверьте отмену ещё раз.", n.conflicts);
  const r = structuredClone(t),
    s = Av(r),
    i = new Date(a.at ?? Date.now()).toISOString();
  for (const {
    analogId: l,
    key: d
  } of n.changes) {
    const p = s.patch.find(u => u.analogId === l && u.key === d);
    kv(ps(r, l), d, p.before);
  }
  s.undoneAt = i;
  const c = (n.conflicts.length ? "Частично отменён" : "Отменён") + " вариант «" + s.name + "»";
  return Sv(r, n.changes, {
    ...a,
    at: i
  }, c, n.conflicts.length ? "Сохранены более поздние изменения." : "Возвращены значения до применения."), {
    ok: !0,
    caseItem: r,
    changes: n.changes,
    conflicts: n.conflicts
  };
}
const Qn = t => Number.isFinite(t) && t > 0;
function hz(t, e) {
  if (t.pendingTradeDecision) return tradeDecisionMessage;
  return t.selectedCount ? t.selectedCount < 3 ? "В выборке меньше трёх аналогов. Сравнение невозможно." : Qn(e.area) ? t.rows.some(a => !Qn(a.area) || !Qn(a.price)) ? "Проверьте цену и площадь каждого выбранного аналога." : e.tradeAdjustment === null || e.tradeAdjustment < -25 || e.tradeAdjustment > 0 ? "Проверьте торг: допустимы значения от −25 до 0 %." : !Qn(t.total) || !Qn(t.pricePerSqm) || !Number.isFinite(t.variationCoeff) || t.rows.some(a => !Qn(a.finalAdjustedPrice) || [a.audit.pFinish, a.audit.pWall, a.audit.pFloor].some(n => !Qn(n))) ? "Проверьте поправки: цена после каждого шага должна быть положительной." : !Number.isSafeInteger(t.total) || t.rows.some(a => !Number.isSafeInteger(a.finalAdjustedPrice)) ? "Слишком большая величина для точного расчёта. Проверьте числа и поправки." : "" : "Укажите площадь объекта оценки." : "Нет выбранных аналогов. Для сравнения нужны хотя бы три.";
}
function Jl(t, e = null) {
  const {
      objectData: a,
      analogs: n
    } = t,
    r = xe(a, n, a.tradeAdjustment),
    s = hz(r, a),
    i = !s,
    c = i && e?.valid ? r.total - e.total : null;
  return {
    valid: i,
    reason: s,
    selectedCount: r.selectedCount,
    total: i ? r.total : null,
    pricePerSqm: i ? r.pricePerSqm : null,
    variationCoeff: i ? r.variationCoeff : null,
    variationPass: i && r.variationPass,
    differenceRub: c,
    differencePercent: c === null ? null : c / e.total * 100,
    rows: r.rows,
    calculation: r
  };
}
function Cv(t, e) {
  const a = e?.changes || [],
    n = Ho(t, a),
    r = e ? Jl(Ho(t, [])) : null;
  return {
    ...n,
    ...Jl(n, r),
    changes: a.map(({
      analogId: s,
      key: i
    }) => Z1(t, n, s, i))
  };
}
function Ev(t, e = null) {
  const a = Mr(t);
  return Cv(a, e && kr(e, a));
}
export function previewSelection(snapshot, ids) {
  return Jl(Ho(snapshot, snapshot.analogs.map(({id}) => ({
    analogId:id, key:"selected", value:ids.has(id)
  }))), snapshot);
}
function LU(t, e = null) {
  const a = Ev(t, e);
  return a.analogs.filter(n => n.selected).map(({
    id: n,
    address: r
  }) => {
    const s = Ho(a, [{
        analogId: n,
        key: "selected",
        value: !1
      }]),
      {
        rows: i,
        calculation: c,
        ...l
      } = Jl(s, a);
    return {
      analogId: n,
      address: r,
      ...l
    };
  });
}
function pz(t, e, a) {
  try {
    if (!t?.id) return _a("Откройте дело перед применением варианта.");
    const n = Mr(e),
      r = kr(a, n),
      s = Mr(t),
      i = $v(n, s);
    if (i.length) return _a("Исходные данные изменились. Сверьте отличия.", i);
    const c = Cv(s, r);
    if (!c.valid) return {
      ..._a(c.reason),
      result: c
    };
    if (!c.changes.length) return {
      ..._a("Вариант совпадает с исходным."),
      result: c
    };
    const l = JSON.stringify(["apply", s, r]);
    return {
      ok: !0,
      reason: "",
      conflicts: [],
      result: c,
      changes: c.changes,
      token: l
    };
  } catch (n) {
    return _a(n.message);
  }
}
function jU(t, e, a, n = {}) {
  const r = pz(t, e, a);
  if (!r.ok) return r;
  if (n.token !== r.token) return _a("Проверьте изменения перед применением ещё раз.");
  try {
    return oz(t, kr(a, e), r.changes, n);
  } catch (s) {
    return _a(s.message);
  }
}
function tr(t) {
  return {
    ok: !1,
    reason: t,
    count: 0,
    rows: []
  };
}
function _v(t, e) {
  if (!e || !Array.isArray(e.drafts) || !e.drafts.length) return tr("Нет сохранённых вариантов. Выгрузите обычный расчёт.");
  if (!t?.id || e.caseId !== t.id || e.base?.caseId !== t.id) return tr("Варианты относятся к другому делу. Откройте расчёт заново.");
  if (e.drafts.length > 3) return tr("Проверьте список вариантов. В одном деле можно сохранить до трёх.");
  try {
    if (xv(e.base, t).length) return tr("Дело изменилось после сохранения вариантов. Сверьте исходные данные или выгрузите обычный расчёт.");
    const a = new Set(),
      n = [];
    for (const r of e.drafts) {
      const s = kr(r, e.base);
      if (a.has(s.id)) return tr("В списке повторяется один и тот же вариант.");
      a.add(s.id);
      const i = Ev(e.base, s);
      if (!i.valid || !Number.isFinite(i.differenceRub)) return tr("Вариант «" + s.name + "»: " + (i.reason || "не удалось сопоставить результаты."));
      n.push({
        name: s.name,
        count: i.selectedCount,
        total: i.total,
        unit: i.pricePerSqm,
        variation: i.variationCoeff / 100,
        difference: i.differenceRub,
        percent: i.differencePercent / 100,
        changes: i.changes.map(c => {
          const l = e.base.analogs.findIndex(p => p.id === c.analogId);
          return {
            title: l < 0 ? "Объект" : "Аналог № " + (e.base.analogs[l].number ?? l + 1),
            field: c.label,
            before: c.key === "selected" ? c.baseText : c.baseEffective,
            after: c.key === "selected" ? c.text : c.effective,
            source: c.source
          };
        })
      });
    }
    return {
      ok: !0,
      reason: "",
      count: n.length,
      rows: n
    };
  } catch {
    return tr("Не удалось проверить сохранённые варианты. Откройте их для сверки или выгрузите обычный расчёт.");
  }
}
function uz(t, e, a) {
  const card = objectCardReport(t || {});
  const n = t || {},
    r = numberedSelection(e),
    s = n.tradeAdjustment ?? -6,
    i = [],
    c = [],
    l = Math.max(5, 2 + r.length),
    d = be(l);
  i.push({
    index: 1,
    height: 26,
    cells: [Ht("A1", `Расчёт сравнительного подхода (прежняя методика) — Дело № ${n.reportNumber || "—"}`, 1)]
  }), c.push(`A1:${d}1`), i.push({
    index: 2,
    height: Xe(n.address, (l - 1) * 21, 28),
    cells: [Ht("A2", "Адрес объекта", 3), Ht("B2", n.address || "—", 4)]
  }), c.push(`B2:${d}2`), i.push({
    index: 3,
    cells: [Ht("A3", "Кадастровый номер", 3), Ht("B3", n.cadastralNumber || "—", 4)]
  }), i.push({
    index: 4,
    cells: [Ht("A4", "Дата оценки", 3), Tn("B4", n.valuationDate)]
  }), i.push({
    index: 5,
    cells: [Ht("A5", "Общая площадь объекта, м²", 3), ue("B5", n.area, 6)]
  }), i.push({
    index: 6,
    cells: [Ht("A6", "Этаж / этажность", 3), Ht("B6", `${card.floor}/${n.totalFloors || "—"}`, 4)]
  }), i.push({
    index: 7,
    height: 36,
    cells: [Ht("A7", "Материал стен / Отделка", 3), Ht("B7", `${card.wallMaterial} / ${n.finish || "—"}`, 4)]
  }), i.push({
    index: 8,
    cells: [Ht("A8", "Поправка на торг (единая), %", 3), ue("B8", s / 100, 7)]
  });
  const p = [Ht("A10", "Показатель / Элемент сравнения", 2), Ht("B10", "Объект оценки", 2)];
  r.forEach((g, b) => {
    p.push(Ht(`${be(3 + b)}10`, `Аналог №${g.documentOrdinal}`, 2));
  }), i.push({
    index: 10,
    height: 33,
    cells: p
  });
  const u = a.rows.map(g => g.audit);
  i.push({
    index: 11,
    height: Math.max(...[n, ...r].map(g => Xe(g.address, 22, 32))),
    cells: [Ht("A11", "Адрес", 3), Ht("B11", n.address || "—", 4), ...r.map((g, b) => Ht(`${be(3 + b)}11`, g.address || "—", 4))]
  }), i.push({
    index: 12,
    cells: [Ht("A12", "Цена предложения, ₽", 3), Ht("B12", "—", 4), ...r.map((g, b) => ue(`${be(3 + b)}12`, g.price, 5))]
  }), i.push({
    index: 13,
    cells: [Ht("A13", "Общая площадь, м²", 3), we("B13", "B5", n.area, 6), ...r.map((g, b) => ue(`${be(3 + b)}13`, g.area, 6))]
  }), i.push({
    index: 14,
    cells: [Ht("A14", "Цена 1 м² до корректировок, ₽/м²", 3), Ht("B14", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}14`, `${v}12/${v}13`, u[b].rawPricePerSqm, 5);
    })]
  }), i.push({
    index: 15,
    cells: [Ht("A15", "Корректировка на торг, %", 3), Ht("B15", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}15`, "$B$8", u[b].tradeAdj / 100, 15);
    })]
  }), i.push({
    index: 16,
    cells: [Ht("A16", "Цена 1 м² после торга, ₽/м²", 3), Ht("B16", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}16`, `${v}14*(1+${v}15)`, u[b].pTrade, 5);
    })]
  }), i.push({
    index: 17,
    cells: [Ht("A17", "Корректировка на отделку, %", 3), Ht("B17", n.finish || "—", 4), ...r.map((g, b) => ue(`${be(3 + b)}17`, u[b].finishAdj / 100, 15))]
  }), i.push({
    index: 18,
    cells: [Ht("A18", "Цена 1 м² после отделки, ₽/м²", 3), Ht("B18", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}18`, `${v}16*(1+${v}17)`, u[b].pFinish, 5);
    })]
  }), i.push({
    index: 19,
    cells: [Ht("A19", "Корректировка на материал стен, %", 3), Ht("B19", card.wallMaterial, 4), ...r.map((g, b) => ue(`${be(3 + b)}19`, u[b].wallAdj / 100, 15))]
  }), i.push({
    index: 20,
    cells: [Ht("A20", "Цена 1 м² после стен, ₽/м²", 3), Ht("B20", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}20`, `${v}18*(1+${v}19)`, u[b].pWall, 5);
    })]
  }), i.push({
    index: 21,
    cells: [Ht("A21", "Корректировка на этаж, %", 3), Ht("B21", `${card.floor}/${n.totalFloors || "—"}`, 4), ...r.map((g, b) => ue(`${be(3 + b)}21`, u[b].floorAdj / 100, 15))]
  }), i.push({
    index: 22,
    cells: [Ht("A22", "Цена 1 м² после этажа, ₽/м²", 3), Ht("B22", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}22`, `${v}20*(1+${v}21)`, u[b].pFloor, 5);
    })]
  }), i.push({
    index: 23,
    height: 34,
    cells: [Ht("A23", "Поправка на площадь, %", 3), Na("B23"), ...r.map((g, b) => {
      const v = be(3 + b),
        M = a.rows[b].areaAdj / 100;
      return Number.isFinite(g.areaAdj) ? ue(v + "23", M, 15) : we(v + "23", "INT(" + v + "28*10000+0.5)/10000", M, 15);
    })]
  }), i.push({
    index: 24,
    cells: [Ht("A24", "Скорректированная цена 1 м², ₽/м²", 11), Ht("B24", "—", 11), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}24`, `ROUND(${v}22*(1+${v}23),0)`, u[b].priceAfterArea, 8);
    })]
  }), i.push({
    index: 25,
    cells: [Ht("A25", "Количество корректировок (Ki)", 3), Ht("B25", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b),
        M = `IF(ABS(${v}15)>0.00001,1,0)+IF(ABS(${v}17)>0.00001,1,0)+IF(ABS(${v}19)>0.00001,1,0)+IF(ABS(${v}21)>0.00001,1,0)+IF(ABS(${v}23)>0.00001,1,0)`;
      return we(`${v}25`, M, u[b].correctionsCount, 10);
    })]
  });
  const m = "C",
    h = r.length ? be(2 + r.length) : "C";
  if (i.push({
    index: 26,
    cells: [Ht("A26", "Весовой коэффициент (Wi)", 3), Ht("B26", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b),
        M = r.length === 1 ? "1" : `IF(SUM($${m}$25:$${h}$25)=0,1/${r.length},(SUM($${m}$25:$${h}$25)-${v}25)/(SUM($${m}$25:$${h}$25)*(${r.length}-1)))`;
      return we(`${v}26`, M, u[b].weight, 7);
    })]
  }), i.push({
    index: 27,
    cells: [Ht("A27", "Взвешенный вклад, ₽/м²", 3), Ht("B27", "—", 4), ...r.map((g, b) => {
      const v = be(3 + b);
      return we(`${v}27`, `${v}24*${v}26`, u[b].priceAfterArea * u[b].weight, 5);
    })]
  }), r.length > 0) {
    i.push({
      index: 28,
      height: 34,
      cells: [Ht("A28", "Расчётная поправка на площадь до округления, справочно", 3), Na("B28"), ...r.map((C, B) => {
        const E = be(3 + B);
        return we(E + "28", "(" + E + "13/$B$5)^0.1-1", Math.pow(C.area / n.area, .1) - 1, 15);
      })]
    }), i.push({
      index: 29,
      height: 22,
      cells: [Ht("A29", "Средневзвешенная цена 1 м²", 11), we("B29", `ROUND(SUM(${m}27:${h}27),0)`, a.pricePerSqm || 0, 8)]
    });
    const g = r.length >= 2 && a.rows.some(C => C.finalAdjustedPrice > 0) ? `STDEV(${m}24:${h}24)/AVERAGE(${m}24:${h}24)` : "0",
      b = "C24:" + h + "24",
      v = "ROUND(AVERAGE(" + b + "),0)",
      M = r.length < 2 ? '""'  : "IF(" + v + ">0,ROUND(SQRT(SUMPRODUCT((" + b + "-" + v + ")^2)/" + (r.length - 1) + "),0)/" + v + ",0)",
      k = calculatePrimaryMarketStats(a.rows.map(C => ({
        price: C.finalAdjustedPrice * C.area,
        area: C.area
      })));
    i.push({
      index: 30,
      height: 22,
      cells: [Ht("A30", "Коэффициент вариации (V)", 11), we("B30", M, r.length>1 && Number.isFinite(a.variationCoeff) ? a.variationCoeff / 100 : "", 9), we("C30", "IF(COUNT(" + b + ')<2,"Один аналог: разброс не проверен",IF(B30<=0.33,"V ≤ 33%","V > 33%"))', r.length < 2 ? "Один аналог: разброс не проверен" : a.variationPass ? "V ≤ 33%" : "V > 33%", 17)]
    }), l > 3 && c.push(`C30:${d}30`), i.push({
      index: 31,
      height: 40,
      cells: [Ht("A31", "ИТОГОВАЯ РЫНОЧНАЯ СТОИМОСТЬ (100% доля, округление до тыс.)", 11), we("B31", "ROUND(B29*$B$5,-3)", a.total, 8)]
    }), i.push({
      index: 32,
      height: 32,
      cells: [Ht("A32", "Вариация до округления, справочно", 3), we("B32", g, k.variationPct / 100, 15)]
    });
    const I = a.shares;
    I.length && i.push({
      index: 33,
      height: 38,
      cells: [Ht("A33", "Расчёт стоимости долей собственности", 11), Ht("B33", "Числитель", 2), Ht("C33", "Знаменатель", 2), Ht("D33", "Доля, %", 2), Ht("E33", "Стоимость доли, ₽", 2)]
    }), I.forEach((C, B) => {
      const E = 34 + B,
        z = C.num > 0 && C.den > 0;
      i.push({
        index: E,
        height: Xe(C.holder, 45),
        cells: [Ht("A" + E, C.holder), ue("B" + E, C.num), ue("C" + E, C.den), z ? we("D" + E, "B" + E + "/C" + E, C.num / C.den, 7) : Na("D" + E), z ? we("E" + E, "ROUND($B$31*D" + E + ",-3)", C.rounded, 5) : Na("E" + E)]
      });
    });
  }
  const sourceNotice=legacySourceNote(e,a.rows);
  if (sourceNotice) {
    const row=(i.at(-1)?.index || 0)+1;
    i.push({index:row,height:45,cells:[Ht("A"+row,sourceNotice,3)]});
    c.push(`A${row}:${d}${row}`);
  }
  const f = [48, 23, ...r.map(() => 22)];
  for (; f.length < 5;) f.push(22);
  return zn({
    rows: i,
    colWidths: f,
    merges: c,
    frozen: 10,
    fixed: 2,
    repeat: 10,
    large: !0,
    landscape: r.length > 5,
    onePage: a.shares.length <= 12
  });
}
function fz(t, e) {
  const a = Array.isArray(e) ? e : [],
    n = calculatePrimaryMarketStats(a),
    r = [],
    s = ["A1:K1"];
  r.push({
    index: 1,
    height: 24,
    cells: [Ht("A1", `Первичная выборка рынка (Таблицы 15 и 16) — Дело № ${t?.reportNumber || "—"}`, 1)]
  });
  const i = ["№", "Статус", "Адрес", "Площадь, м²", "Этаж", "Цена, ₽", "Цена 1 м², ₽/м²", "Материал стен", "Отделка", "Источник", "Ссылка"];
  r.push({
    index: 3,
    height: 36,
    cells: i.map((d, p) => Ht(`${be(p + 1)}3`, d, 2))
  });
  const c = [],
    l = a.map((d, p) => ({
      a: d,
      i: p,
      complete: Number(d.price) > 0 && Number(d.area) > 0
    }));
  if (l.sort((d, p) => Number(p.complete) - Number(d.complete)), l.forEach(({
    a: d,
    i: p,
    complete: u
  }, m) => {
    const h = 4 + m;
    r.push({
      index: h,
      height: Math.max(Xe(d.address, 42, 34), Xe(d.source, 19), Xe(d.finish, 17), Xe(d.wallMaterial, 17)),
      cells: [ue("A" + h, p + 1, 17), Ht("B" + h, u ? d.selected ? "В расчёте" : "Первичная" : "Неполная"), Ht("C" + h, d.address), ue("D" + h, d.area, 6), Ht("E" + h, d.floor || d.totalFloors ? (d.floor || "—") + "/" + (d.totalFloors || "—") : "", 17), ue("F" + h, d.price, 5), u ? we("G" + h, "F" + h + "/D" + h, d.price / d.area, 5) : Na("G" + h), Ht("H" + h, d.wallMaterial, 17), Ht("I" + h, d.finish), Ht("J" + h, d.source), uv(d, "K" + h, c)]
    });
  }), n.count) {
    const d = 5 + a.length,
      p = 3 + n.count;
    r.push({
      index: d,
      height: 26,
      cells: [Ht("A" + d, "Таблица 16 · Статистика по полным предложениям: " + n.count, 11)]
    }), s.push("A" + d + ":K" + d), r.push({
      index: d + 1,
      height: 33,
      cells: [Ht("A" + (d + 1), "Показатель", 2), Ht("D" + (d + 1), "Площадь, м²", 2), Ht("F" + (d + 1), "Цена, ₽", 2), Ht("G" + (d + 1), "Цена за м², ₽", 2)]
    }), s.push("A" + (d + 1) + ":C" + (d + 1)), [["Минимум", "MIN", "min"], ["Максимум", "MAX", "max"], ["Среднее", "AVERAGE", "mean"], ["Медиана", "MEDIAN", "median"]].forEach(([u, m, h], f) => {
      const g = d + 2 + f;
      r.push({
        index: g,
        height: 24,
        cells: [Ht("A" + g, u, 3), ...[["D", "Area", 6], ["F", "Price", 5], ["G", "PSqm", 5]].map(([b, v, M]) => we(b + g, m + "(" + b + "4:" + b + p + ")", n[h + v], M))]
      }), s.push("A" + g + ":C" + g);
    }), n.count > 1 && (r.push({
      index: d + 6,
      height: 24,
      cells: [Ht("A" + (d + 6), "Коэффициент вариации (V)", 3), we("G" + (d + 6), "STDEV(G4:G" + p + ")/AVERAGE(G4:G" + p + ")", n.variationPct / 100, 9)]
    }), s.push("A" + (d + 6) + ":C" + (d + 6)));
  }
  return zn({
    rows: r,
    colWidths: [7, 15, 42, 15, 12, 19, 17, 17, 17, 19, 23],
    merges: s,
    hyperlinks: c,
    frozen: 3,
    fixed: 2,
    large: !0,
    onePage: a.length <= 12
  });
}
function mz(t, e, a, n) {
  const card = objectCardReport(e || {});
  const r = e || {},
    signer = outputSigner(r),
    s = [],
    i = [["Дело / Отчёт №", r.reportNumber || t?.number || "—"], ["Статус дела", t?.status || "—"], ["Компания", signer.company || "—"], ["Оценщик", signer.name], ["Заказчик", r.client || "—"], ["Дата оценки", r.valuationDate, "date"], ["Дата составления отчёта", r.reportDate, "date"], ["Адрес объекта", r.address || "—"], ["Кадастровый номер", r.cadastralNumber || "—"], ["Площадь / Планировка / Этаж", `${card.area} м² / ${card.short} / ${card.floor} из ${r.totalFloors || "—"}`], ["Итоговая рыночная стоимость (100%), ₽", a.total, "B31", 8], ["Средневзвешенная цена, ₽/м²", a.pricePerSqm, "B29", 8], ["Коэффициент вариации (V)", a.variationCoeff == null ? null : a.variationCoeff / 100, "B30", 9], ["Проверка ФСО", `${n.passedCount} из ${n.totalChecks} (${n.canMarkReady ? "Готово к выпуску" : "Требует проверки"})`]];
  return s.push({
    index: 1,
    height: 24,
    cells: [Ht("A1", `Сводка по делу № ${r.reportNumber || "—"}`, 1)]
  }), i.forEach(([c, l, d, p], u) => {
    const m = u + 3,
      h = "B" + m,
      f = d === "date" ? Tn(h, l) : d ? we(h, "'Сравнительный подход'!" + d, l, p) : Ht(h, l);
    s.push({
      index: m,
      height: Math.max(Xe(c, 39), Xe(l, 58)),
      cells: [Ht("A" + m, c, 3), f]
    });
  }), zn({
    rows: s,
    colWidths: [39, 58],
    merges: ["A1:B1"],
    landscape: !1,
    frozen: 1
  });
}
function K1(t) {
  if (t?.calc17?.enabled === true) return;
  const e = t?.tradeAdjustment;
  if (pendingTradeDecision(t)) throw new Error(tradeDecisionMessage);
  if (e !== void 0 && !Number.isFinite(e)) throw new Error("Укажите поправку на торг числом (можно 0) на вкладке «Аналоги и поправки».");
}
async function Iv(t, e, a = {}) {
  const n = t || {},
    r = Array.isArray(e) ? e : [],
    s = h => Number.isFinite(Number(h)) && Number(h) > 0;
  if (n.calc17?.enabled !== true && r.some(h => h.selected && (!s(h.area) || !s(h.price) || !s(n.area)))) throw new Error("Проверьте площадь объекта, цены и площади выбранных аналогов перед выгрузкой Excel.");
  K1(n);
  const i = xe(n, r, n.tradeAdjustment),
    c = {
      number: n.reportNumber,
      ...a.caseItem,
      objectData: n,
      analogs: r
    },
    l = evaluateCaseQuality(c, i, a.appraiserProfile || null);
  requireExportable(i);
  let d = [];
  if (a.includeScenarios === !0 && i.calc17) throw new Error("Откройте сохранённый вариант нового расчёта и выгрузите его отдельно. Старые варианты не подставляются.");
  if (a.includeScenarios === !0) {
    const h = _v(c, a.scenarios);
    if (!h.ok) throw new Error(h.reason);
    d = h.rows;
  }
  const p = new oi();
  const draft = a.isDraft ?? !l.canMarkReady;
  if (i.calc17) {
    const view = reportView(n,i,numberedSelection(r,i.rows));
    const tools = {text:Ht,number:ue,formula:we,date:Tn,height:Xe,letter:be,sheet:zn};
    ZR(p,calcSheets(tools,view,r),draft,true);
  } else ZR(p, [{
    name: "Сравнительный подход",
    ...uz(n, r, i)
  }, {
    name: "Выборка рынка (Табл. 15-16)",
    ...fz(n, r)
  }, {
    name: "Сводка и ФСО",
    ...mz(c, n, i, l)
  }, ...tz(n, r, i, d)], draft);
  const m = `Расчет_сравнительный_№_${String(n.reportNumber || "без_номера").replace(/[^\wа-яА-ЯёЁ-]/g, "_")}${d.length ? "_с_вариантами" : ""}${draft ? "_ПРОЕКТ" : ""}.xlsx`;
  if (typeof window < "u" && typeof document < "u") {
    const h = await p.generateAsync({
      type: "blob"
    });
    if (!a.skipDownload) {
      a.beforeExcelDownload && (await a.beforeExcelDownload());
      const f = URL.createObjectURL(h),
        g = document.createElement("a");
      g.href = f, g.download = m, document.body.appendChild(g), g.click(), document.body.removeChild(g), setTimeout(() => URL.revokeObjectURL(f), 1e3);
    }
    return h;
  }
  return await p.generateAsync({
    type: "nodebuffer"
  });
}
const Zr = "Дело или профиль изменились. Откройте расчёт заново.",
  gz = "Для выгрузки Excel выберите аналоги и проверьте цены и площади.";
function vz(t, e) {
  const a = t.getCase(),
    n = t.actor(),
    r = t.employeeId();
  if (!a?.id || !n || !r || !e()) throw Error(Zr);
  const s = structuredClone(a),
    i = structuredClone(t.profile(s)),
    c = JSON.stringify(s),
    l = JSON.stringify(i),
    d = () => {
      try {
        const u = t.getCase(),
          m = t.getCases();
        return e() && u === a && n === t.actor() && r === t.employeeId() && m.filter(h => h?.id === a.id).length === 1 && m.includes(a) && c === JSON.stringify(u) && l === JSON.stringify(t.profile(u)) && da(m, t.read());
      } catch {
        return !1;
      }
    };
  if (!d()) throw Error(Zr);
  K1(s.objectData);
  const p = xe(s.objectData, s.analogs, s.objectData.tradeAdjustment);
  requireExportable(p);
  if (!Number.isFinite(p.total) || p.total <= 0) throw Error(gz);
  return {
    item: s,
    profile: i,
    result: p,
    isCurrent: d,
    employeeId: r
  };
}
function bz({
  item: t,
  result: e,
  profile,
  employeeId: a
}, n) {
  const r = e.variationCoeff,
    s = Number.isFinite(r) ? r.toFixed(2).replace(".", ",") + "%" : "—";
  return {
    employeeId: a,
    caseId: t.id,
    caseNumber: t.number,
    actionType: "export_excel",
    draft: !evaluateCaseQuality(t,e,profile).canMarkReady,
    label: n ? "Выгружен расчёт Excel со сценариями (.xlsx)" : "Выгружен расчёт Excel (.xlsx)",
    details: "Итого: " + pe(e.total) + ", V=" + s
  };
}
function yz(t) {
  let e = null;
  function a() {
    const r = e;
    e = null, r?.life.abort(), r?.action?.dispose();
  }
  function n(r) {
    const s = r.querySelector("[data-excel-scenarios]"),
      i = r.querySelector("#btn-export-excel-sidebar"),
      c = t.getCase()?.id;
    if (!s || !i || !c) return;
    const l = e = {
        life: new AbortController(),
        busy: !1
      },
      d = () => e === l && s.isConnected && t.getCase()?.id === c;
    async function p(u = !1, m = null) {
      if (!d()) return {
        ok: !1,
        error: Zr
      };
      if (l.busy) return {
        ok: !1,
        error: "Excel уже формируется."
      };
      l.busy = !0, i.disabled = !0, i.setAttribute("aria-busy", "true");
      try {
        const h = vz(t, d),
          {
            item: f,
            profile: g,
            isCurrent: b
          } = h,
          v = await t.options(f, {
            includeScenarios: u,
            expected: m,
            isCurrent: b
          });
        if (!b()) throw Error(Zr);
        if (u && (!v.includeScenarios || !v.scenarios)) throw Error("Варианты изменились. Проверьте их перед выгрузкой.");
        await t.generate(f.objectData, f.analogs, {
          ...v,
          caseItem: f,
          appraiserProfile: g,
          async beforeExcelDownload() {
            if (!b() || (await v.beforeExcelDownload?.(), !b())) throw Error(Zr);
          }
        });
        try {
          t.log(bz(h, u));
        } catch {
          return d() && t.notify("Excel готов. Не удалось обновить журнал."), {
            ok: !0
          };
        }
        return d() && t.notify(u ? "Excel со сценариями готов" : "Excel готов"), {
          ok: !0
        };
      } catch (h) {
        const f = h?.message || "Не удалось подготовить Excel.";
        t.onError?.(f, c);
        return d() && t.notify(f), {
          ok: !1,
          error: f
        };
      } finally {
        l.busy = !1, i.isConnected && (i.disabled = !1, i.removeAttribute("aria-busy"));
      }
    }
    i.addEventListener("click", () => p(!1), {
      signal: l.life.signal
    }), l.action = t.mount(s, {
      caseId: c,
      isActive: d,
      getCase: () => d() ? t.getCase() : null,
      download: u => p(!0, u),
      openScenarios: () => {
        d() && t.openScenarios();
      }
    });
  }
  return {
    attach: n,
    dispose: a
  };
}
const Mz = "rusocenka_scenarios",
  wz = 3,
  _u = ["workspaces"],
  xz = "Варианты в этом деле изменены в другой вкладке. Обновите список, прежде чем продолжить.",
  Aa = (t, e = xz) => {
    if (!t) throw new Error(e);
  },
  Lv = t => t + "_" + crypto.randomUUID(),
  us = t => typeof t == "string" && t.length > 0 && t.length <= 256 && t === t.trim() && !/[\p{Cc}\p{Cf}]/u.test(t);
function Vs(t) {
  const {
    id: e,
    caseId: a,
    revision: n
  } = t || {};
  return Aa(us(a) && us(e) && Number.isSafeInteger(n) && n > 0), {
    id: e,
    caseId: a,
    revision: n
  };
}
function Yl(t) {
  const {
    caseId: e,
    drafts: a
  } = t || {};
  Aa(us(e), "Не удалось определить дело для сравнения."), Aa(Array.isArray(a) && a.length <= wz, "Можно сохранить не более трёх вариантов.");
  const n = Mr(t.base);
  Aa(n.caseId === e, "Исходный расчёт относится к другому делу.");
  const r = new Set(),
    s = new Set(),
    i = Array.from(a, c => {
      const l = c?.id ?? Lv("draft");
      Aa(us(l) && !r.has(l), "Два варианта имеют один идентификатор. Обновите список.");
      const d = typeof c?.name == "string" ? c.name.normalize("NFC").trim().replace(/\s+/gu, " ") : "";
      Aa(d && d.length <= 64 && !/[\p{Cc}\p{Cf}]/u.test(d), "Введите название варианта до 64 символов.");
      const p = d.toLocaleLowerCase("ru").replaceAll("ё", "е");
      return Aa(!s.has(p), "Вариант с таким названием уже есть. Укажите другое."), s.add(p), r.add(l), kr({
        id: l,
        name: d,
        changes: c.changes
      }, n);
    });
  return {
    caseId: e,
    base: n,
    drafts: i
  };
}
function $z(t) {
  t.createObjectStore("workspaces", {
    keyPath: "caseId"
  });
}
function Sz(t) {
  const e = {
    QuotaExceededError: "В браузере нет места. Сохранённые варианты не изменены.",
    VersionError: "Варианты созданы в более новой версии. Откройте актуальную сборку.",
    BlockedError: "Хранилище вариантов занято. Закройте другие вкладки и повторите.",
    SecurityError: "Браузер запретил локальное хранение. Проверьте разрешения сайта.",
    InvalidStateError: "Хранилище вариантов недоступно. Закройте другие вкладки и повторите."
  }[t?.name];
  return e ? new DOMException(e, t.name) : t || new Error("Вариант не сохранён. Повторите попытку.");
}
function jv(t) {
  const e = Vs(t);
  return Aa(Array.isArray(t.drafts) && t.drafts.every(a => us(a?.id)), "Нарушена структура черновика. Существующие варианты не изменены."), {
    ...Yl(t),
    ...e,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt
  };
}
async function qi(t, e) {
  const a = await de(t.get(e.caseId));
  return Aa(a?.id === e.id && a.revision === e.revision), jv(a);
}
function Iu(t) {
  const e = new Date().toISOString();
  return {
    ...t,
    id: Lv("scenarios"),
    revision: 1,
    createdAt: e,
    updatedAt: e
  };
}
function kz({
  name: t = Mz,
  indexedDB: e,
  locks: a
} = {}) {
  const n = ii(t, e, {
      version: 1,
      writable: _u,
      define: $z,
      explain: Sz
    }),
    r = Ko(t);
  async function s(i) {
    const c = await n.write(i);
    return r.notify(), c;
  }
  return {
    async get(i) {
      Aa(us(i), "Не удалось определить дело для сравнения.");
      const c = await n.read(_u, ({
        workspaces: l
      }) => de(l.get(i)));
      return c ? jv(c) : null;
    },
    async save(i) {
      const c = Yl(i),
        l = i.id !== void 0 || i.revision !== void 0 ? Vs(i) : null;
      return s(async ({
        workspaces: d
      }) => {
        if (!l) {
          Aa(!(await de(d.getKey(c.caseId))));
          const m = Iu(c);
          return await de(d.add(m)), m;
        }
        const p = await qi(d, l);
        Aa(JSON.stringify(p.base) === JSON.stringify(c.base), "Исходный расчёт изменился. Для новой базы начните сравнение заново.");
        const u = {
          ...p,
          drafts: c.drafts,
          revision: l.revision + 1,
          updatedAt: new Date().toISOString()
        };
        return await de(d.put(u)), u;
      });
    },
    async replace(i, c) {
      const l = Vs(i),
        d = Iu(Yl({
          caseId: l.caseId,
          base: c,
          drafts: []
        }));
      return s(async ({
        workspaces: p
      }) => (await qi(p, l), await de(p.put(d)), d));
    },
    async remove(i) {
      const c = Vs(i);
      return s(async ({
        workspaces: l
      }) => (await qi(l, c), await de(l.delete(c.caseId)), !0));
    },
    async withCurrent(i, c) {
      const l = Vs(i);
      return Jo(d => n.write(async ({
        workspaces: p
      }) => {
        const u = await qi(p, l);
        return So(c, u, d);
      }), {
        locks: a
      });
    },
    subscribe: r.subscribe,
    close() {
      return r.close(), n.close();
    }
  };
}
const Dv = kz(),
  Az = "Дело изменилось во время подготовки Excel. Откройте актуальный расчёт и повторите выгрузку.",
  Lu = "Варианты изменились. Проверьте их ещё раз перед выгрузкой Excel.";
async function Cz(t, {
  includeScenarios: e = !1,
  isCurrent: a,
  expected: n
} = {}, r = Dv) {
  const s = t?.id;
  function i() {
    if (!s || t.id !== s || typeof a != "function" || a() !== !0) throw new Error(Az);
  }
  i();
  if (t.objectData?.calc17?.enabled === true) {
    requireExportable(xe(t.objectData,t.analogs || [],t.objectData.tradeAdjustment));
    if (e) throw new Error("Откройте вариант нового расчёта и выгрузите его отдельно.");
  }
  if (e === !1) return {
    beforeExcelDownload: i
  };
  if (e !== !0) throw new Error("Для выгрузки вариантов выберите «Excel со сценариями».");
  const {
    id: c,
    revision: l
  } = n ?? {};
  if (n?.caseId !== s || !c || !Number.isSafeInteger(l) || l < 1) throw new Error(Lu);
  async function d() {
    const u = await r.get(s);
    if (i(), !u || u.caseId !== s || u.id !== c || u.revision !== l) throw new Error(Lu);
    const {
      base: m,
      drafts: h
    } = u;
    if (!h?.length) throw new Error("В деле пока нет сохранённых вариантов. Выберите обычный Excel.");
    if (xv(m, t).length) throw new Error("Исходные данные сценариев изменились. Сверьте варианты или выгрузите обычный Excel.");
    return {
      caseId: s,
      base: m,
      drafts: h,
      revision: l
    };
  }
  return {
    includeScenarios: !0,
    scenarios: await d(),
    async beforeExcelDownload() {
      i(), await d();
    }
  };
}
const Ez = "Варианты изменились. Проверьте их перед повторной выгрузкой.",
  _z = "Не удалось прочитать варианты. Обычный Excel доступен без них.",
  ju = "Не удалось выгрузить книгу со сценариями.",
  Iz = () => ({
    kind: "none"
  });
function Lz(t, e, a) {
  return !!t?.id && t.caseId === a && e?.caseId === a && e.id === t.id && Number.isSafeInteger(t.revision) && t.revision > 0 && e.revision === t.revision;
}
function Du(t, e, a = _v) {
  if (t?.objectData?.calc17?.enabled === true || !t?.id || !e || t.id !== e.caseId || !e.drafts?.length) return Iz();
  const n = a(t, e);
  return !n.ok || n.count !== e.drafts.length ? {
    kind: "issue",
    reason: n.reason || "Проверьте сохранённые варианты расчёта."
  } : {
    kind: "choice",
    count: n.count
  };
}
function jz(t, e) {
  const {
      caseId: a,
      getCase: n,
      isActive: r,
      openScenarios: s
    } = e,
    i = e.repository || Dv,
    c = t.ownerDocument;
  let l = 0,
    d = !1,
    p = !1,
    u = !1,
    m;
  const h = () => !d && t.isConnected && r() && n()?.id === a,
    f = (z, P, K) => {
      const rt = c.createElement(z);
      return P && rt.setAttribute(P, ""), z === "button" && (rt.type = "button"), K && (rt.textContent = K), rt;
    },
    g = f("button");
  g.id = "btn-export-excel-scenarios";
  const b = f("p", "data-excel-issue");
  b.setAttribute("role", "status");
  const v = f("button", "data-excel-open-scenarios", "К вариантам расчёта"),
    M = f("span", "data-excel-count");
  M.setAttribute("aria-hidden", "true"), g.append(f("span", null, "Excel со сценариями"), M);
  function k(z, P = "") {
    const K = t.contains(c.activeElement),
      rt = [];
    z.kind === "choice" && (M.textContent = String(z.count), g.setAttribute("aria-label", "Excel со сценариями. Вариантов: " + z.count), g.title = "Добавить отдельный лист с сохранёнными вариантами расчёта", rt.push(g));
    const D = z.reason || P;
    D && (b.textContent = D, rt.push(b), s && (z.kind === "issue" || z.kind === "choice") && rt.push(v)), (rt.length !== t.childNodes.length || rt.some((G, $) => G !== t.childNodes[$])) && t.replaceChildren(...rt), t.hidden = !rt.length, K && !t.contains(c.activeElement) && (rt.find(G => G.tagName === "BUTTON") || c.getElementById("btn-export-excel-sidebar"))?.focus({
      preventScroll: !0
    });
  }
  async function I(z = "") {
    if (!h()) return;
    if (n()?.objectData?.calc17?.enabled === true) {
      l++; m = null; k(Iz()); return;
    }
    if (p) {
      u = !0;
      return;
    }
    const P = ++l;
    try {
      const K = await i.get(a);
      if (!h() || P !== l) return;
      const rt = Du(n(), K);
      m = rt.kind === "choice" ? K : null, k(rt, z);
    } catch {
      if (!h() || P !== l) return;
      m = null, k({
        kind: "error",
        reason: _z
      });
    }
  }
  async function C() {
    if (!h() || p || !m) return;
    const z = m,
      P = c.activeElement === g;
    p = !0, l++, g.disabled = !0, g.setAttribute("aria-busy", "true");
    let K = "";
    try {
      const rt = await i.get(a);
      if (!h()) return;
      if (!Lz(z, rt, a) || Du(n(), rt).kind !== "choice") {
        K = Ez;
        return;
      }
      const D = await e.download(z);
      D?.ok || (K = D?.error || ju);
    } catch {
      K = ju;
    } finally {
      p = !1, g.disabled = !1, g.removeAttribute("aria-busy"), h() && P && c.activeElement === c.body && g.isConnected && g.focus({
        preventScroll: !0
      }), h() && (u || K) && (u = !1, await I(K));
    }
  }
  const B = () => {
    h() && !p && s?.();
  };
  g.addEventListener("click", C), v.addEventListener("click", B);
  const E = i.subscribe(() => I());
  return I(), {
    refresh: () => I(),
    dispose() {
      d = !0, l++, E?.(), g.removeEventListener("click", C), v.removeEventListener("click", B), t.replaceChildren(), t.hidden = !0;
    }
  };
}
function Fv(t, e = "file") {
  return String(t || "").replace(/[\\/:*?"<>|]+/g, "_").replace(/\s+/g, " ").trim() || e;
}
function Ui(t, e, a, n) {
  const r = Fv(a, n);
  let s = `${e}/${r}`;
  if (!t.has(s)) return t.add(s), s;
  const i = r.lastIndexOf("."),
    c = i > 0 ? r.slice(0, i) : r,
    l = i > 0 ? r.slice(i) : "";
  let d = 2;
  for (; t.has(`${e}/${c}_${d}${l}`);) d++;
  return s = `${e}/${c}_${d}${l}`, t.add(s), s;
}
async function exportReportPackage(t, e = null, a = {}) {
  if (!t || !t.objectData) throw new Error("Не переданы данные дела для пакетной выгрузки");
  const n = t.objectData,
    r = Array.isArray(t.analogs) ? t.analogs : [],
    s = xe(n, r, n.tradeAdjustment);
  requireExportable(s);
  if (!Number.isFinite(s.total) || s.total <= 0) throw new Error("Расчёт не сформирован: выберите аналоги перед выгрузкой пакета.");
  const signer = outputSigner(n,e,a),
    i = evaluateCaseQuality(t, s, signer.person),
    c = signer.draft || (a.isDraft == null && !i.canMarkReady),
    l = !!a.preserveHighlights,
    d = await reportAttachments(a.attachments,s) || {
      photos: [],
      documents: [],
      maps: [],
      analogScreenshots: []
    },
    p = Fv(n.reportNumber || t.number || "без_номера", "delo"),
    u = `${c ? "_ПРОЕКТ" : ""}${l ? "_проверка" : ""}`,
    m = await exportApartmentReport(n, r, signer.person, {
      ...(signer.managed && {signerPages:a.signerPages,signerIssue:signer.issue}),
      attachments: d,
      periodicRefs: a.periodicRefs,
      preserveHighlights: l,
      isDraft: c,
      omitTemplateContacts: a.omitTemplateContacts === true,
      skipDownload: !0
    }),
    h = await Iv(n, r, {
      caseItem: t,
      appraiserProfile: signer.person,
      isDraft: c,
      skipDownload: !0
    }),
    f = new oi(),
    g = new Set(),
    b = `01_Отчет_об_оценке_№_${p}${u}.docx`,
    v = `02_Расчет_сравнительный_№_${p}${u}.xlsx`;
  f.file(b, m), f.file(v, h);
  const M = Array.isArray(d.photos) ? d.photos : [];
  M.forEach((P, K) => {
    if (!P?.data) return;
    const rt = Ui(g, "03_Фотографии_объекта", P.name, `photo_${K + 1}.jpg`);
    f.file(rt, P.data);
  });
  const k = Array.isArray(d.maps) ? d.maps : [];
  k.forEach((P, K) => {
    if (!P?.data) return;
    const rt = Ui(g, "04_Карты_и_скриншоты_аналогов", `карта_${P.name || K + 1}`, `map_${K + 1}.jpg`);
    f.file(rt, P.data);
  });
  const I = Array.isArray(d.analogScreenshots) ? d.analogScreenshots : [];
  I.forEach((P, K) => {
    if (!P?.data) return;
    const rt = Ui(g, "04_Карты_и_скриншоты_аналогов", `аналог_${P.name || K + 1}`, `analog_${K + 1}.jpg`);
    f.file(rt, P.data);
  });
  const C = Array.isArray(d.documents) ? d.documents : [];
  C.forEach((P, K) => {
    if (!P?.data) return;
    const rt = Ui(g, "05_Документы_дела", P.name, `doc_${K + 1}.pdf`);
    f.file(rt, P.data);
  });
  if (signer.snapshot && (signer.visibleDocs.length || signer.incomplete)) {
    const {addSignerFilesToZip} = await import("./signer-files.js");
    const snapshot = {...signer.snapshot,documents:signer.visibleDocs};
    await addSignerFilesToZip(f,{signerSnapshot:snapshot},{
      signal:a.signal,incompleteReason:signer.incomplete ? signer.issue : ""
    });
  }
  const B = new Date().toLocaleString("ru-RU"),
    E = [`ПАКЕТ ДОКУМЕНТОВ ПО ДЕЛУ № ${n.reportNumber || t.number || "—"}`, `Сформировано: ${B}`, `Компания: ${signer.fullCompany || "Не указана"}`, `Оценщик: ${signer.name}`, `Объект: ${objectCardReport(n).title}, ${n.address || "—"} (КН ${n.cadastralNumber || "—"}, ${objectCardReport(n).area} м²)`, `Итоговая рыночная стоимость (100%): ${pe(s.total)} (${Ae(s.pricePerSqm)})`, `Вариация выборки V: ${s.selectedCount>1 && Number.isFinite(s.variationCoeff) ? s.variationCoeff.toFixed(2)+"%" : "не определена"} (порог проверки 33%)`, `Внутренняя проверка: ${i.passedCount} из ${i.totalChecks} (${c ? "ПРОЕКТ" : "Готов к выпуску"})`, "", "СОСТАВ АРХИВА:", `• ${b} — ${c ? "проект отчёта" : "отчёт об оценке"} Word`, `• ${v} — расчёт сравнительного подхода и статистика рынка с живыми формулами`, `• 03_Фотографии_объекта/ — ${M.filter(P => P?.data).length} файл(ов)`, `• 04_Карты_и_скриншоты_аналогов/ — ${k.filter(P => P?.data).length + I.filter(P => P?.data).length} файл(ов)`, `• 05_Документы_дела/ — ${C.filter(P => P?.data).length} файл(ов)`];
  if (signer.snapshot && (signer.visibleDocs.length || signer.incomplete))
    E.push("• 06_Документы_оценщика/ — оригиналы для приложения № 1: " + signer.visibleDocs.length + "; порядок и SHA-256 в manifest.json");
  if (signer.issue) E.push("", "ПРОЕКТ. " + signer.issue);
  if (s.calc17 && s.shareMode === "individual") {
    const summary = partialShareTitle(s);
    const individual = [
      ...(summary ? [summary, "Остаток права не оценивался."] : []),
      ...s.shares.map(P => "Самостоятельная доля " + P.shareFraction + ": " + pe(P.rounded))
    ];
    E.splice(6, 0, ...individual);
  }
  f.file("README_состав_пакета.txt", E.join(`
`));
  const z = `Дело_№_${p}_пакет${u}.zip`;
  if (typeof window < "u" && typeof document < "u") {
    const P = await f.generateAsync({
      type: "blob",
      compression: "DEFLATE",
      compressionOptions: {
        level: 6
      }
    });
    if (a.onWord?.(m), a.onExcel?.(h), !a.skipDownload) {
      const download = () => {
        const url = URL.createObjectURL(P), link = document.createElement("a");
        link.href = url;
        link.download = z;
        document.body.appendChild(link);
        try { link.click(); }
        finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1e3); }
      };
      if (a.onDownload) a.onDownload(download);
      else download();
    }
    return P;
  }
  return await f.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: {
      level: 6
    }
  });
}
const me = t => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"),
  Wi = t => {
    if (!t) return "—";
    // A calendar day on the form is not an instant at midnight UTC.
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t));
    if (day) return day[3] + "." + day[2] + "." + day[1];
    const e = new Date(t);
    return Number.isNaN(e.getTime()) ? me(t) : `${String(e.getDate()).padStart(2, "0")}.${String(e.getMonth() + 1).padStart(2, "0")}.${e.getFullYear()}`;
  },
  Pr = t => t == null || !Number.isFinite(Number(t)) ? "—" : new Intl.NumberFormat("ru-RU").format(t);
function Pz(t) {
  return av(t).map(e => `
    <section class="print-photos-section" style="break-before:page;break-inside:avoid">
      <h2>${me(e.title)}${e.number > 1 ? " · " + e.number : ""}</h2>
      <div class="print-photo-grid" style="display:grid;grid-template-columns:${e.layout === "pair" ? "1fr 1fr" : "1fr"};gap:4mm">
        ${e.items.map(a => `
          <figure class="print-photo" style="min-width:0;padding:0;border:0;text-align:center;break-inside:avoid">
            <img src="${me(t[a.index].url)}" alt="${me(a.caption)}"
                 style="display:block;margin:auto;width:${a.width}mm;height:${a.height}mm;max-width:100%;max-height:none;object-fit:contain">
            <figcaption style="margin-top:2mm;color:inherit;font-size:10pt;line-height:1.25;overflow-wrap:anywhere">${me(a.caption)}</figcaption>
          </figure>`).join("")}
      </div>
    </section>`).join("");
}
function correctionsLine(t) {
  const e = [];
  return Math.abs(t.tradeAdjustment || 0) > .001 && e.push(`торг ${We(t.tradeAdjustment)}`), Math.abs(t.finishAdj || 0) > .001 && e.push(`отделка ${We(t.finishAdj)}`), Math.abs(t.wallAdj || 0) > .001 && e.push(`стены ${We(t.wallAdj)}`), Math.abs(t.floorAdj || 0) > .001 && e.push(`этаж ${We(t.floorAdj)}`), Math.abs(t.areaAdj || 0) > .001 && e.push(`площадь ${We(t.areaAdj)}`), e.length ? e.join(", ") : "без корректировок";
}
function signerPrintDetails(signer) {
  const {person,name,contacts,sro,organization,organizationDetails,policy} = signer;
  const rows = [
    ["Оценщик",[name,...contacts].join("\n")],["Членство в СРО",sro.join("\n")],
    ["Аттестаты",person.qualAttest],["Образование",person.education],
    ["Страхование оценщика",person.insurance],["Независимость оценщика",person.independence],
    ["Организация",organizationDetails.join("\n")],["Страхование организации",policy],
    ["Независимость организации",organization.independence]
  ];
  return `<section style="overflow-wrap:anywhere">
    <h2>Сведения об оценщике и организации</h2>
    <table class="print-table print-kv"><tbody>${rows.filter(([,value]) => value).map(([title,value]) =>
      `<tr><th>${me(title)}</th><td style="white-space:pre-line">${me(value)}</td></tr>`).join("")}</tbody></table>
  </section>`;
}

function signerPrintAppendix({managed,issue,copies}) {
  if (!managed) return "";
  const heading = "<h2>Приложение № 1. Документы оценщика</h2>" +
    (issue ? "<p><strong>ПРОЕКТ.</strong> " + me(issue) + "</p>" : "");
  if (!copies.length) return '<section style="break-inside:avoid">' + heading + "</section>";
  return copies.map(({page,caption},i) => {
    const source = page.dataUrl;
    if (!source?.startsWith("data:" + page.mime + ";base64,"))
      throw new Error("Не удалось подготовить страницу документа оценщика к печати.");
    const rows = Math.ceil(caption.length / 72) + (!i ? Math.ceil(issue.length / 72) : 0);
    const maxHeight = Math.max(100,(i ? 238 : 221) - 6 * rows);
    return `<section class="print-signer-copy" style="break-before:page;break-inside:avoid;margin:0">
      ${!i ? heading : ""}
      <figure style="margin:0;text-align:center;break-inside:avoid">
        <figcaption style="font-size:9.5pt;font-weight:600;overflow-wrap:anywhere;margin:2mm 0 3mm">${me(caption)}</figcaption>
        <img src="${me(source)}" alt="${me(caption)}" style="display:block;margin:auto;object-fit:contain;width:100%;max-height:${maxHeight}mm">
      </figure>
    </section>`;
  }).join("");
}

function renderPrintReport(t, e, a = null, options = {}) {
  if (!t || !t.objectData) return '<article class="print-doc"><p>Дело не выбрано.</p></article>';
  const n = t.objectData,
    card = objectCardReport(n),
    r = xe(n, t.analogs || [], n.tradeAdjustment),
    signer = outputSigner(n,e,options),
    s = evaluateCaseQuality(t, r, signer.person),
    i = r.shares || [],
    c = n.reportNumber || t.number,
    l = r.total ? zl(r.total) : "",
    d = signer.name,
    selected = numberedSelection(t.analogs,r.rows),
    active = r.calc17 && reportView(n,r,selected),
    sourceNotice = !active ? legacySourceNote(t.analogs,selected) : "",
    materials = (a?.documents || []).filter(m=>m.kind === 'calc17' && permittedDocument(m,r)),
    documents = (a?.documents || []).filter(m=>m.kind !== 'calc17'),
    p = active ? "" : selected.map(m => `
    <tr>
      <td class="num">${m.documentOrdinal}</td>
      <td>
        <div>${me(m.address)}</div>
        <div class="muted">${me(m.source || "Открытый рынок")}${m.url ? ` · ${me(m.url)}` : ""}</div>
        <div class="muted">${correctionsLine(m)}</div>
      </td>
      <td class="num">${Pr(m.area)}</td>
      <td class="num">${Pr(m.price)}</td>
      <td class="num">${Pr(m.initialPricePerSqm)}</td>
      <td class="num">${Ls(m.weight)}</td>
      <td class="num">${Pr(m.finalAdjustedPrice)}</td>
    </tr>
  `).join(""),
    u = !active && i.length > 1 ? `
    <section>
      <h2>4. Распределение стоимости по долям</h2>
      <table class="print-table">
        <thead>
          <tr><th>Собственник</th><th>Доля</th><th>Доля, %</th><th>Рыночная стоимость, руб.</th></tr>
        </thead>
        <tbody>
          ${i.map(m => `
            <tr>
              <td>${me(m.holder)}</td>
              <td class="num">${me(m.shareFraction)}</td>
              <td class="num">${me(m.percentOfTotal)}</td>
              <td class="num">${Pr(m.rounded)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </section>
  ` : "";
  return `
    <article class="print-doc${active ? " print-calc17" : ""}">
      <header class="print-head">
        <div>
          <div class="print-brand" style="overflow-wrap:anywhere">${me(signer.company || "Оценка недвижимости")}</div>
          <div class="muted">${me(signer.cover.slice(1).join(" · "))}</div>
        </div>
        <div class="print-meta">
          <div>${!signer.draft && s.canMarkReady && !a?.isDraft && (!active || r.complete) ? "Отчёт об оценке" : "ПРОЕКТ (ЧЕРНОВИК) · Отчёт об оценке"}</div>
          <div class="print-report-no">№ ${me(c)}</div>
          <div>${signer.managed && !validDay(n.reportDate) ? "Дата составления не указана" : "от " + Wi(n.reportDate || t.updatedAt)}</div>
        </div>
      </header>

      ${signer.issue ? `<p><strong>ПРОЕКТ.</strong> ${me(signer.issue)}</p>` : ""}
      <h1>Отчёт об оценке рыночной стоимости</h1>
      <p class="print-subtitle">${me(card.title)} · сравнительный подход · ФСО № 7<br>
        <small>Экспресс-версия. Полный отчёт формируется в Word (.docx).</small></p>

      <section>
        <h2>1. Объект оценки и задание на оценку</h2>
        <table class="print-table print-kv" style="white-space:pre-wrap;overflow-wrap:anywhere;table-layout:fixed">
          <tbody>
            <tr><th>Адрес объекта</th><td>${me(n.address || "—")}</td></tr>
            <tr><th>Кадастровый номер</th><td>${me(n.cadastralNumber || "—")}</td></tr>
            <tr><th>Общая площадь</th><td>${me(card.area)} м²</td></tr>
            <tr><th>Этаж / этажность</th><td>${me(card.floor)} / ${me(n.totalFloors || "—")}</td></tr>
            <tr><th>Планировка / комнаты</th><td>${me(card.rooms)}</td></tr>
            <tr><th>Материал стен / отделка</th><td>${me(card.wallMaterial)} / ${me(n.finish || "—")}</td></tr>
            ${objectPrintRows(n, card)}
            <tr><th>Заказчик оценки</th><td>${me(n.client || "—")}</td></tr>
            <tr><th>Оценщик</th><td>${me(d)}</td></tr>
            <tr><th>Дата оценки</th><td>${Wi(n.valuationDate)}</td></tr>
            <tr><th>Цель оценки</th><td>${me(String(n.purpose || "").trim() || "—")}</td></tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>2. Итоговая рыночная стоимость</h2>
        ${active && r.partialShares && r.complete ? '<p><b>'+me(partialShareTitle(r))+'</b> Остаток не оценивался.</p>' : ''}
        <div class="print-total">
          <div class="print-total-label">Рыночная стоимость полного права собственности</div>
          <div class="print-total-value">${pe(r.total)}</div>
          <div class="print-total-words">${r.total ? `${me(l)} рублей` : "Расчёт не сформирован"}</div>
        </div>
        <table class="print-table">
          <tbody>
            <tr>
              <th>Удельная цена</th><td class="num">${Ae(r.pricePerSqm)}</td>
              <th>Аналогов в расчёте</th><td class="num">${r.selectedCount}</td>
            </tr>
            <tr>
              <th>Коэффициент вариации</th>
              <td class="num">${r.selectedCount>1 && r.variationCoeff != null ? r.variationCoeff.toFixed(2).replace(".", ",") + "%" : "—"}</td>
              <th>Внутренняя проверка</th><td class="num">${signer.draft || !s.canMarkReady ? "Проект" : "Пройдена"} (${s.passedCount}/${s.totalChecks})</td>
            </tr>
          </tbody>
        </table>
      </section>

      ${active ? printCalculation(active,me) : `
      <section>
        <h2>3. Расчёт сравнительного подхода</h2>
        ${r.rows.length ? `
          <table class="print-table print-analogs">
            <thead>
              <tr>
                <th>№</th>
                <th>Аналог, источник и поправки</th>
                <th>Площадь, м²</th>
                <th>Цена предложения, руб.</th>
                <th>Цена 1 м², руб.</th>
                <th>Вес</th>
                <th>Скорр. цена 1 м², руб.</th>
              </tr>
            </thead>
            <tbody>${p}</tbody>
          </table>
          ${sourceNotice ? `<p class="print-note legacy-source-note">${me(sourceNotice)}</p>` : ""}
          <p class="print-note">Поправка на торг: ${We(n.tradeAdjustment)}. Веса зависят от числа учтённых поправок. Итог округлён до тысяч рублей.</p>
        ` : `
          <p class="print-note">Выборка аналогов не сформирована. Добавьте не менее трёх аналогов со ссылками на объявления.</p>
        `}
      </section>

      ${u}`}

      <section style="break-inside:avoid">
        <h2>${active ? "7" : i.length > 1 ? "5" : "4"}. Заключение</h2>
        ${active && !r.complete ? "<p>Расчёт не завершён. Данные проекта требуют проверки.</p>" : `<p>
          По состоянию на ${Wi(n.valuationDate)} рыночная стоимость ${active && r.shareMode === "individual" ?
            "полного права на квартиру" : "объекта оценки"} по адресу
          ${me(n.address || "—")} (КН ${me(n.cadastralNumber || "не указан")}) составляет <strong>${pe(r.total)}</strong>${r.total ? ` (${me(l)} рублей)` : ""}.
        </p>${active && r.shareMode === "individual" ? `
          ${i.map(part=>`<p>Рыночная стоимость самостоятельной доли ${me(part.shareFraction)}:
            <strong>${pe(part.rounded)}</strong>.</p>`).join("")}
          ${r.partialShares ? "<p>Остальные доли не оценивались.</p>" : ""}
        ` : ""}`}
        <div class="print-signatures">
          <div>
            <div class="muted">Оценщик</div>
            <div class="print-sign-line">${me(d)}</div>
          </div>
          <div>
            <div class="muted">Подпись / дата</div>
            <div class="print-sign-line">${me(signer.signature)}</div>
          </div>
        </div>
      </section>

      ${signer.managed ? signerPrintDetails(signer) : ""}
      ${signerPrintAppendix(signer)}

      ${a?.maps?.length ? a.maps.map(m => `
        <section style="break-inside:avoid;break-before:page">
          <h2>Карта расположения объекта и аналогов</h2>
          <img style="display:block;width:100%;max-height:230mm;object-fit:contain" src="${me(m.url)}" alt="${me(m.name)}">
        </section>`).join("") : ""}

      ${Pz(a?.reportPhotos ?? a?.photos ?? [])}

      ${printMaterials(materials,me)}

      ${documents.length ? `
        <section class="print-docs-section">
          <h2>Приложение. Документы объекта оценки</h2>
          <ul class="print-doc-list">
            ${documents.map(m => `<li>${me(m.caption || documentLabel(m))}${m.documentInfo?.source ? " · Предоставил: " + me(m.documentInfo.source) : ""} · ${me(documentCopyStatus(m,m.pages?.length || 0))}</li>`).join("")}
          </ul>
          ${documents.map(doc=>(doc.pages || []).map((url,index)=>`<div style="break-before:page;break-inside:avoid"><p>${me(doc.caption || documentLabel(doc))} · стр. ${index+1}</p><img style="width:100%;height:225mm;object-fit:contain" src="${me(url)}" alt=""></div>`).join("")).join("")}
        </section>
      ` : ""}

      <footer class="print-footer">
        Экспресс-версия для печати и проверки. Полный отчёт формируется в Word (.docx).
      </footer>
    </article>
  `;
}

export { K1, Iv, yz, Cz, jz, exportReportPackage, renderPrintReport, fv, Ev, _U, EU, Av, xv, dz, wz, Dv, Mr, pz, LU, IU, jU };
