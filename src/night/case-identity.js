// A partial file cannot establish ownership of an existing document, order or
// release merely by reusing its caseId. A complete workspace ZIP restores all
// sections together, so this check is intentionally confined to partial input.
const normalized = value => String(value ?? "").trim().replace(/\s+/gu," ").toLocaleLowerCase("ru");
const cadastral = value => normalized(value).replace(/\s+/gu,"");
const changed = (a,b) => !!a && !!b && a !== b;
export function unrelatedCase(saved, incoming) {
  if (!saved || !incoming || saved.id !== incoming.id) return true;
  if (changed(saved.createdAt,incoming.createdAt) &&
      Date.parse(saved.createdAt) !== Date.parse(incoming.createdAt)) return true;
  if (changed(saved.orderId,incoming.orderId)) return true;
  const from = saved.objectData ?? {}, to = incoming.objectData ?? {};
  const oldCad = cadastral(from.cadastralNumber), newCad = cadastral(to.cadastralNumber);
  if (oldCad && newCad) return oldCad !== newCad;
  const before = normalized(from.address), after = normalized(to.address);
  if (before && before !== after) return true;
  if (oldCad && !before) return true;
  return !before && changed(normalized(saved.number),normalized(incoming.number));
}
export const wrongCase = "Идентификатор совпал, но данные относятся к другому делу. Прежние файлы и выпуски нельзя прикрепить к нему.";
export const missingCase = "Для этого идентификатора осталась связь с файлами, выпуском или заказом без исходного дела. Принадлежность не подтверждена.";
