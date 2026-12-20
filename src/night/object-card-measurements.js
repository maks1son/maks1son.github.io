const fields = Object.freeze({
  area: { label: "Общая площадь (м²)", decimal: true, min: Number.MIN_VALUE },
  floor: { label: "Этаж", free: true },
  totalFloors: { label: "Этажность дома", min: 1 },
  livingArea: { label: "Жилая площадь (м²)", decimal: true, min: 0, optional: true },
  kitchenArea: { label: "Площадь кухни (м²)", decimal: true, min: 0, optional: true },
  ceilingHeight: { label: "Высота потолков (м)", decimal: true, min: Number.MIN_VALUE, optional: true },
});
const text = value => String(value ?? "");
const escape = value => text(value).replace(/[&<>"']/g, character =>
  ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[character]);
const own = (object, key) => Object.hasOwn(object ?? {}, key);
const cardOf = data => data?.objectCard && typeof data.objectCard === "object" &&
  !Array.isArray(data.objectCard) ? data.objectCard : {};

export function objectMeasureText(data, name) {
  const card = cardOf(data);
  return name === "floor" && typeof card.floorLabel === "string" && card.floorLabel.trim()
    ? card.floorLabel : text(data?.[name]);
}

export function parseObjectMeasure(name, entered) {
  const specification = fields[name];
  if (!specification) throw new RangeError("Unrecognized object measurement");
  const trimmed = text(entered).trim();
  if (!trimmed) return {value:null, label:"", error:""};
  if (specification.free && /^[\p{L}][\p{L}\p{M}\p{N} ./‑–-]{1,59}$/u.test(trimmed)) {
    return {value:null, label:trimmed, error:""};
  }
  const expression = specification.decimal ? /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/ : /^[+-]?\d+$/;
  const value = Number(trimmed.replace(",", "."));
  if (!expression.test(trimmed) || !Number.isFinite(value) ||
      !specification.decimal && !Number.isSafeInteger(value) ||
      specification.min !== undefined && value < specification.min) {
    const error = specification.free ? "Укажите целый номер этажа или название, например «цоколь»."
      : specification.decimal ? "Укажите допустимую величину числом, без единиц измерения."
      : "Укажите положительное целое число.";
    return {value:null, label:"", error};
  }
  if (specification.decimal && trimmed.replace(/[+.,-]/g, "").replace(/^0+|0+$/g, "").length > 15) {
    return {value:null,label:"",error:"Слишком много значащих цифр. Уточните точность измерения."};
  }
  return {value:Object.is(value,-0) ? 0 : value, label:"", error:""};
}

export function renderObjectMeasure(name, data, {required = !fields[name].optional} = {}) {
  const field = fields[name], id = "object-measure-" + name;
  const mode = field.free ? "" : field.decimal ? ' inputmode="decimal"' : ' inputmode="numeric"';
  return '<div class="form-field"><label for="' + id + '">' + field.label + '</label>' +
    '<input type="text" name="' + name + '" id="' + id + '" value="' + escape(objectMeasureText(data,name)) +
    '" autocomplete="off" data-object-measure aria-describedby="' + id + '-error"' + mode + (required ? ' required' : '') + '>' +
    '<small id="' + id + '-error" role="status" hidden></small></div>';
}

export function measureContradictions(values) {
  const {floor, totalFloors, area, livingArea, kitchenArea} = values;
  return {
    ...(floor !== null && totalFloors !== null && floor > totalFloors
      ? {floor:"Этаж выше этажности. Проверьте оба значения."} : {}),
    ...(area !== null && (livingArea ?? 0) + (kitchenArea ?? 0) > area + 0.00001
      ? {livingArea:kitchenArea ? "Жилая площадь и площадь кухни в сумме больше общей площади." : "Жилая площадь больше общей площади."} : {})
  };
}

export function checkObjectMeasures(form) {
  const controls = Array.from(form.querySelectorAll("[data-object-measure]"));
  const parsed = Object.fromEntries(controls.map(control => [control.name, parseObjectMeasure(control.name,control.value)]));
  const contradictions = measureContradictions(Object.fromEntries(Object.entries(parsed).map(([name, item]) => [name,item.value])));
  for (const control of controls) {
    const message = parsed[control.name].error || contradictions[control.name] || "";
    control.setCustomValidity(message);
    if (message) control.setAttribute("aria-invalid", "true");
    else control.removeAttribute("aria-invalid");
    const note = form.querySelector("#" + control.id + "-error");
    if (note && note.textContent !== message) note.textContent = message;
    if (note) note.hidden = !message;
  }
  return !Object.values(parsed).some(item => item.error) && !Object.keys(contradictions).length;
}

export function bindObjectMeasures(form) {
  const update = event => { if (event.target.hasAttribute?.("data-object-measure")) checkObjectMeasures(form); };
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  checkObjectMeasures(form);
}

export function applyObjectMeasures(data, formData, edited, {creating = false} = {}) {
  for (const [name,specification] of Object.entries(fields)) {
    if (!formData.has(name) || !creating && !edited?.has(name)) continue;
    const item = parseObjectMeasure(name,formData.get(name));
    if (item.error) throw new Error(item.error);
    if (item.value === null && specification.optional) delete data[name];
    else data[name] = item.value;
    if (name === "floor" && (item.label || own(cardOf(data),"floorLabel"))) {
      const card = {...cardOf(data),schema:cardOf(data).schema ?? 1};
      if (item.label) card.floorLabel = item.label;
      else delete card.floorLabel;
      data.objectCard = card;
    }
  }
  return data;
}
