import {en,Nn} from "./common.js";

// A different flat in the same building does not invalidate building data.
// A different building does: keep the old values for review, not for export.
const houseKey = value => en(Nn(value)).replace(/\s*[,;]\s*/gu,",");
const text = value => String(value ?? "");
const escape = value => text(value).replace(/[&<>"']/g, c =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const card = data => data?.objectCard && typeof data.objectCard === "object" && !Array.isArray(data.objectCard)
  ? data.objectCard : {};
const houseFields = Object.freeze({
  totalFloors:"Этажность", wallMaterial:"Материал стен", buildYear:"Год постройки", series:"Серия",
  domclickUrl:"Ссылка на дом", housingClass:"Класс жилья", gasSupply:"Газоснабжение",
  playground:"Детская площадка", sportsGround:"Спортивная площадка", entranceSecurity:"Домофон и вход",
  parking:"Парковка", stopDistance:"Расстояние до остановки", envDesc:"Окружение и благоустройство"
});
const cardFields = Object.freeze({wallMaterialText:"Материал стен", buildingType:"Тип дома"});
const knownInfra = {school:"Школа",kindergarten:"Детский сад",bank:"Банк",services:"Служба быта",retail:"Торговые предприятия",pharmacy:"Аптека"};
const hasValue = value => value !== null && value !== undefined && value !== "";

export function previousObjectHouse(before, after, edits = new Set()) {
  if (!houseKey(before?.address) || houseKey(before.address) === houseKey(after?.address)) return null;
  const values = {};
  for (const name of Object.keys(houseFields)) {
    if (!edits.has(name) && hasValue(before[name])) values[name] = before[name];
  }
  const details = {};
  for (const name of Object.keys(cardFields)) {
    if (!edits.has(name) && !(name === "wallMaterialText" && edits.has("wallMaterial")) && hasValue(card(before)[name]))
      details[name] = card(before)[name];
  }
  const infra = {};
  const confirmed = before.fieldSources?.infra?.confirmedKeys;
  for (const name of Object.keys(knownInfra)) {
    if (!edits.has("infra_" + name) && typeof before.infra?.[name] === "boolean" &&
        (before.templateExample === true || confirmed?.includes?.(name))) infra[name] = before.infra[name];
  }
  return Object.keys(values).length || Object.keys(details).length || Object.keys(infra).length
    ? { address:before.address, values, details, infra } : null;
}

export function separateObjectHouse(before, after, edits) {
  const history = previousObjectHouse(before,after,edits);
  if (!history) return null;
  for (const name of Object.keys(history.values)) after[name] = name === "totalFloors" ? null : "";
  const details = {...card(after),schema:card(after).schema ?? 1};
  for (const name of Object.keys(history.details)) delete details[name];
  if (Object.hasOwn(history.details,"buildingType")) delete details.buildingTypeId;
  details.previousHouses = [history, ...(Array.isArray(details.previousHouses) ? details.previousHouses : [])];
  after.objectCard = details;
  if (Object.keys(history.infra).length) {
    after.infra = {...after.infra};
    after.fieldSources = {...after.fieldSources};
    const origin = after.fieldSources.infra ?? {};
    for (const name of Object.keys(history.infra)) after.infra[name] = false;
    after.fieldSources.infra = {...origin,confirmedKeys:(Array.isArray(origin.confirmedKeys) && origin.confirmedKeys || [])
      .filter(name => !Object.hasOwn(history.infra,name))};
  }
  if (after.fieldSources) {
    after.fieldSources = {...after.fieldSources};
    for (const name of Object.keys(history.values)) delete after.fieldSources[name];
  }
  return history;
}

export function renderPreviousObjectHouses(data) {
  const items = card(data).previousHouses;
  if (!Array.isArray(items) || !items.length) return "";
  return '<details class="form-field"><summary>Сведения по прежнему адресу</summary>' + items.map(item => {
    if (!item?.address) return "";
    const facts = [...Object.entries(houseFields).filter(([name]) => !Object.hasOwn(item.details ?? {},"wallMaterialText") || name !== "wallMaterial")
      .map(([name,label]) => [label,item.values?.[name]]),
      ...Object.entries(cardFields).map(([name,label])=>[label,item.details?.[name]]),
      ...Object.entries(knownInfra).map(([name,label])=>[label,typeof item.infra?.[name] === "boolean" ? item.infra[name] ? "Есть" : "Нет" : null])];
    return '<p><strong>' + escape(item.address) + '</strong></p><ul>' +
      facts.filter(([,value])=>hasValue(value)).map(([label,value])=>'<li>'+escape(label)+': '+escape(value)+'</li>').join("") + '</ul>';
  }).join("") + '</details>';
}
