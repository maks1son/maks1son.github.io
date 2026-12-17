// Read-only projection: never feed prose, new categories or fallbacks into CALC.
import { readObjectCard } from "./object-card-data.js";
import { bathroomValue, safeHouseUrl } from "./object-card-inspection.js";

const missing = "—";
const clean = value => typeof value === "string" || typeof value === "number" && Number.isFinite(value)
  ? String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "").replace(/\r\n?/g, "\n").trim() : "";
const valueOf = value => clean(value) || missing;
const count = value => /^\d+$/.test(clean(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0 ? Number(value) : 0;
const decimal = value => valueOf(value).replace(/^(-?\d+)\.(\d+)$/, "$1,$2");
const date = value => clean(value).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3.$2.$1");
const escape = value => String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const lines = (...items) => items.filter(Boolean).join("\n");
const populated = rows => rows.filter(([, value]) => value && value !== missing);

function layoutText(data, card) {
  const layout = card.layout || "unknown";
  const n = layout === "apartment" && count(card.rooms ?? data.rooms);
  const total = layout === "room" && count(card.apartmentRooms);
  let rooms = missing, short = "Планировка не указана", title = "", gen = "", acc = "";
  if (n) {
    const suffix = n % 100 >= 11 && n % 100 <= 14 ? "комнат" : n % 10 === 1 ? "комната" :
      n % 10 >= 2 && n % 10 <= 4 ? "комнаты" : "комнат";
    rooms = n + " " + suffix;
    short = n + "-комн. квартира";
    title = n + "-комнатная квартира";
    gen = n + "-комнатной квартиры";
    acc = n + "-комнатную квартиру";
  } else if (layout === "studio") {
    rooms = short = "Студия";
    title = "студия"; gen = "студии"; acc = "студию";
  } else if (layout === "room") {
    const tail = total ? " в " + total + "-комнатной квартире" : "";
    rooms = short = "Комната" + tail;
    title = "комната" + tail; gen = "комнаты" + tail; acc = "комнату" + tail;
  } else if (layout === "free") {
    rooms = short = "Свободная планировка";
    title = gen = acc = "свободная планировка";
  } else if (layout === "other" && clean(card.roomDescription)) {
    rooms = short = clean(card.roomDescription);
    title = gen = acc = "планировка: " + rooms;
  }
  const suffix = text => text ? " (" + text + ")" : "";
  return {
    layout, roomCount: n || null, rooms, short, title: "Жилое помещение" + suffix(title),
    genitive: "жилого помещения" + suffix(gen), accusative: "жилое помещение" + suffix(acc)
  };
}

function balconyText(data, card) {
  const legacy = clean(data.balcony).toLowerCase();
  const note = clean(card.outdoorNote);
  if (legacy !== "да") return legacy === "нет" ? "Нет" : missing;
  const items = Array.isArray(card.outdoor) ? card.outdoor.filter(i => i?.type === "balcony" || i?.type === "loggia") : [];
  if (!items.length) return lines("Есть, вид, количество и остекление не указаны", note);
  const totals = { balcony: 0, loggia: 0 };
  const rows = items.map(item => {
    const type = item.type === "balcony" ? "Балкон" : "Лоджия";
    const glazing = item.glazing === "open" ? "без остекления" : item.glazing === "glazed" ? "с остеклением" :
      item.glazing === "partial" ? "частичное остекление" : "остекление не указано";
    const comment = clean(item.comment);
    return type + " " + (++totals[item.type]) + ": " + glazing + (comment ? "; " + comment : "");
  });
  const summary = [totals.balcony && "Балконов: " + totals.balcony, totals.loggia && "Лоджий: " + totals.loggia].filter(Boolean).join("; ");
  return lines(summary, ...rows, note);
}

const modes = {
  provided: ["Натурный осмотр с фотофиксацией", "Оценщиком проведён натурный осмотр объекта оценки с фотофиксацией."],
  no_access: ["Документы и фотографии Заказчика, без доступа", "Оценщику не был предоставлен доступ в оцениваемое помещение. Оценка выполнена по правоустанавливающим документам и фотографиям, предоставленным Заказчиком."],
  partial: ["Частичный осмотр", "Проведён частичный осмотр объекта оценки."],
  in_person: ["Очный осмотр", "Оценщиком проведён очный осмотр объекта оценки."],
  customer_photos: ["Фотографии заказчика", "Для описания объекта оценки использованы фотографии, предоставленные заказчиком."],
  remote: ["Дистанционно по документам и фотографиям", "Объект оценки изучен дистанционно по документам и фотографиям."],
  unavailable: ["Доступ не предоставлен", "Оценщику не был предоставлен доступ в оцениваемое помещение."],
  other: ["Другой способ", "В карточке указан иной способ осмотра."]
};
function inspectionText(data, card) {
  const key = clean(data.inspectionAccess) || (data.templateExample === true && data.reportNumber === "19/0826-2" ? "no_access" : "");
  const [source, sentence] = Object.hasOwn(modes, key) ? modes[key] : ["Способ осмотра не указан.", "Способ осмотра не указан."];
  const visit = ["provided","in_person","partial"].includes(key);
  const materials = clean(card.inspection?.materials);
  const when = date(data.inspectionDate);
  const details = lines(when && (visit ? "Дата осмотра: " : "Дата, указанная в карточке осмотра: ") + when,
    materials && "Материалы: " + materials, clean(card.inspection?.note));
  return { visit, inspection: lines(sentence, details), inspectionSource: lines(source, details) };
}

// A manual statement is not a default: warn rather than silently replacing it.
export function objectReportConflict(data = {}) {
  const mode = clean(data.inspectionAccess);
  if (!Object.hasOwn(modes, mode) || mode === "other") return "";
  const personal = ["provided","in_person","partial"].includes(mode);
  if (mode === "partial" && !clean(data.objectCard?.inspection?.note)) return "Уточните, какая часть объекта осмотрена и куда не было доступа.";
  const overrides = data.reportTextOverrides || {};
  const paragraphs = [overrides.inspectionAccessText, overrides.conditionText, overrides.finishDescText,
    overrides.locationDistrictText, data.objectCard?.inspection?.note].map(clean).filter(Boolean);
  for (const paragraph of paragraphs) {
    const text = paragraph.replace(/\s+/g, " ");
    const inspected = /(?<!не )(?<!не был )(?:пров[её]л(?:а)?|провед[её]н|выполнен|осуществл[её]н)\s+(?:натурный|очный|личный)\s+осмотр|(?:натурный|личный|очный)\s+осмотр(?:\s+объекта(?:\s+оценки)?)?\s+(?:провед[её]н|состоялся|выполнен)|оценщик\s+(?:лично\s+осмотрел|осмотрел(?:\s+объект(?:\s+оценки)?)?\s+на месте)|(?:по данным|в процессе)\s+(?:личн|натурн|очн)ого\s+осмотр/iu.test(text);
    const denied = /(?:не\s+(?:был\s+)?предоставлен\s+доступ|доступ(?:\s+в\s+помещение)?\s+(?:не\s+(?:был\s+)?предоставлен|отсутствовал)|в доступе отказано)/iu.test(text);
    const absent = /осмотр(?:\s+объекта(?:\s+оценки)?)?\s+не\s+(?:был\s+)?(?:провед[её]н|проводился|состоялся)|без\s+(?:личного|натурного|очного)\s+осмотра|без выезда/iu.test(text);
    const whole = /(?:все помещения|весь объект|вся квартира)\s+(?:были?\s+)?осмотрен|(?:осмотрены?\s+все помещения|осмотрен\s+весь объект|осмотрена\s+вся квартира)|осмотр(?:\s+объекта(?:\s+оценки)?)?\s+(?:провед[её]н|выполнен)\s+в полном объ[её]ме/iu.test(text);
    if (!personal && inspected || mode === "partial" && (whole || absent) || personal && mode !== "partial" && (denied || absent)) {
      return "Текст осмотра противоречит выбранному способу. Проверьте комментарий и ручные тексты отчёта.";
    }
  }
  return "";
}

function buildingText(data, key, original) {
  const value = clean(data[key]);
  return data.templateExample || data.fieldSources?.[key]?.source || value !== original ? value : "";
}
function surroundings(data) {
  const labels = { school: "Школа", kindergarten: "Детский сад", bank: "Банк", services: "Бытовые услуги", retail: "Магазины", pharmacy: "Аптека" };
  const keys = data.fieldSources?.infra?.confirmedKeys;
  return Object.entries(labels).flatMap(([key, label]) => {
    const flag = data.infra?.[key];
    const confirmed = data.templateExample || (Array.isArray(keys) ? keys.includes(key) : flag === false);
    return confirmed && typeof flag === "boolean" ? [[label, flag ? "Есть" : "Нет"]] : [];
  });
}

export function objectCardReport(data = {}) {
  const card = readObjectCard(data) || {};
  const distance = buildingText(data, "stopDistance", "в шаговой доступности.");
  const supplement = populated([
    ["Жилая площадь, м²", decimal(data.livingArea)], ["Площадь кухни, м²", decimal(data.kitchenArea)],
    ["Высота потолков, м", decimal(data.ceilingHeight)], ["Класс жилья", clean(data.housingClass)],
    ["Вид объекта по ЕГРН", clean(data.propertyType)],
    ["Уточнение отделки", clean(card.finishNote)]
  ]);
  return {
    ...layoutText(data, card), ...inspectionText(data, card), supplement,
    registrationDate: date(data.propertyRegistrationDate),
    area: decimal(data.area), floor: clean(card.floorLabel) || valueOf(data.floor),
    houseType: valueOf(card.buildingType), wallMaterial: clean(card.wallMaterialText) || valueOf(data.wallMaterial),
    bathroom: valueOf(card.bathrooms ? bathroomValue(card.bathrooms).value : data.bathroom),
    balcony: balconyText(data, card),
    domclickUrl: safeHouseUrl(data.domclickUrl),
    stopDistance: /^\d+(?:[.,]\d+)?$/.test(distance) ? decimal(distance) + " м" : distance || missing
  };
}

export function objectSheetRows(data = {}, report = objectCardReport(data)) {
  return populated([
    ...report.supplement.filter(([key]) => !/^(Жилая площадь|Площадь кухни)/.test(key)),
    ["Тип дома", report.houseType], ["Серия дома", clean(data.series)], ["Газоснабжение", clean(data.gasSupply)],
    ["Санузлы", report.bathroom], ["Балконы и лоджии", report.balcony], ["Мебель и техника", clean(data.furniture)],
    ["Осмотр и материалы", report.inspection], ["Ссылка на дом", report.domclickUrl],
    ["Дата регистрации права", report.registrationDate], ["Правоустанавливающий документ", clean(data.basisDoc)], ["Обременения", clean(data.encumbrances)],
    ["Расстояние до остановки", report.stopDistance], ...surroundings(data),
    ["Детская площадка", buildingText(data, "playground", "да")], ["Спортивная площадка", buildingText(data, "sportsGround", "нет")],
    ["Вход в дом", buildingText(data, "entranceSecurity", "на входе в подъезд – железная дверь, домофон")],
    ["Парковка", buildingText(data, "parking", "стихийная парковка возле дома")],
    ["Окружение", buildingText(data, "envDesc", "Детская площадка, зеленые насаждения, стихийная парковка возле дома")]
  ]);
}

export function objectPrintRows(data = {}, report = objectCardReport(data)) {
  const rows = populated([
    ["Жилая площадь, м²", decimal(data.livingArea)], ["Площадь кухни, м²", decimal(data.kitchenArea)],
    ["Год постройки", clean(data.buildYear)], ["Состояние", clean(data.condition)], ["Дата выписки ЕГРН", date(data.egrnDate)],
    ...objectSheetRows(data, report)
  ]);
  return rows.map(([title, text]) => "<tr><th>" + escape(title) + "</th><td>" + escape(text) + "</td></tr>").join("\n");
}

// Only amend known paragraphs of the checked donor. Text in cells, legal
// quotations and the assessor's own prose must not be subject to a global find.
const donorText = /<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g;
function setParagraph(paragraph, value) {
  let first = true;
  return paragraph.replace(donorText, () => {
    if (!first) return "";
    first = false;
    const text = escape(value).replace(/\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
    return '<w:t xml:space="preserve">' + text + "</w:t>";
  });
}

export function objectDocumentTemplate(xml, data, report = objectCardReport(data)) {
  const changes = {
    "4658403B": () => clean(data.reportTextOverrides?.inspectionAccessText) || report.inspection,
    "579CA3B2": text => text.replace(/, а также сведений, сообщенных во время интервью[\s\S]*$/, "."),
    "46F9FB92": text => text.replace(/, а также из достоверности данных, полученных в результате осмотра[\s\S]*$/, ".")
  };
  if (!clean(data.reportDate)) {
    changes["16CAA021"] = text => text.replace(" от —г. (далее Отчет)", " (дата отчёта не указана; далее Отчет)");
  }
  if (!report.visit) {
    changes["1432ABFE"] = changes["6387C921"] = text =>
      text.replace(", с учетом обстоятельств, выявленных в процессе осмотра", "");
    changes["71138E8A"] = text => text.replace(" и осмотра объекта оценки", "");
  }
  if (report.layout !== "apartment") {
    changes["0F9AED89"] = () => "Объект оценки – жилое помещение.";
    changes["760832C8"] = () => "Категория – жилые помещения.";
    changes["60FB6B58"] = text => text.replace("что квартира имеет", "что объект оценки имеет");
    changes["30A2BE1D"] = text => text.replace("жилое помещение (квартира)", "жилое помещение");
    changes["09CC2A85"] = text => text.replace("являются объект жилой недвижимости – квартира", "является жилое помещение");
  }
  let longCoverTitle = false;
  return xml.replace(/<w:p\b[^>]*\bw14:paraId="([0-9A-F]+)"[^>]*>[\s\S]*?<\/w:p>/g, (paragraph, id) => {
    if (id === "01AA5FC2" || id === "54494A05") {
      const rendered = paragraph.replace(/(<w:t\b[^>]*>[^<]*?)жилого помещения \(квартиры\)/u,(_,start) => start + escape(report.genitive));
      // Long cover descriptions can add a line, pushing the year past the
      // intentional page break. Borrow only from the two adjacent empty
      // spacers in the pinned donor; keep shorter covers unchanged.
      if (id === "01AA5FC2") longCoverTitle = [...rendered.matchAll(donorText)].map(match => match[1]).join("").length > 120;
      return rendered;
    }
    if (longCoverTitle && (id === "23D81146" || id === "331B7CED") &&
        /^<w:p\b[^>]*><w:pPr>[\s\S]*?<\/w:pPr><\/w:p>$/.test(paragraph) &&
        !/<w:(?:sectPr|pageBreakBefore)\b/.test(paragraph)) return "";
    if (!Object.hasOwn(changes, id)) return paragraph;
    const text = [...paragraph.matchAll(donorText)].map(match => match[1]).join("")
      .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&amp;", "&");
    const replacement = changes[id](text);
    return text === replacement ? paragraph : setParagraph(paragraph, replacement);
  });
}
