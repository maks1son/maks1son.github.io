import { samaraDay } from './orders-time.js';

const formats = new Map([
  ['export_excel','excel'],
  ['export_zip','zip'], ['export_zip_bundle','zip'],
]);
const counter = () => ({ drafts:0, finals:0, unknown:0 });

// Дополняет workMetrics, не меняя сохранённые итоги или журнал. ZIP — одна
// операция, а не отдельные выгрузки находящихся в нём Word и Excel.
export function observedExports(store, from, to, select = () => true, usableCase = () => true) {
  const result = { excel:counter(), zip:counter(), observedFrom:null, observedTo:null };
  const counted = new Set();
  for (const event of store.events || []) {
    if (!event?.caseId || !event.employeeId || !select(event.employeeId) || !usableCase(event.caseId)) continue;
    const timestamp = Date.parse(event.timestamp);
    if (!Number.isFinite(timestamp)) continue;
    const day = samaraDay(timestamp);
    if (day < from || day > to) continue;
    if (!result.observedFrom || day < result.observedFrom) result.observedFrom = day;
    if (!result.observedTo || day > result.observedTo) result.observedTo = day;

    const format = formats.get(event.actionType);
    if (!format || event.id && counted.has(event.id)) continue;
    if (event.id) counted.add(event.id);
    // В старых журналах наличие файла или отсутствие предупреждения ещё не
    // доказывает, что выпуск был чистовым.
    const bucket = event.draft === true ? 'drafts' : event.draft === false ? 'finals' : 'unknown';
    result[format][bucket]++;
  }
  return result;
}
