// Организационные сроки — календарные даты в Самаре, журнал — точные моменты в UTC.
const zone = 'Europe/Samara';
const formatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const dateTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: zone, dateStyle: 'short', timeStyle: 'short',
});
export const samaraDay = (instant = Date.now()) => formatter.format(new Date(instant));
export const when = instant => instant && Number.isFinite(Date.parse(instant)) ? dateTime.format(new Date(instant)) : '—';
export const validDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
export const printDay = day => validDay(day) ? day.split('-').reverse().join('.') : 'Без срока';
export const shiftDay = (day, delta) => new Date(Date.parse(day) + delta * 86400000).toISOString().slice(0, 10);
export const completed = order => ['Готов', 'Передан заказчику'].includes(order.status);
export const activeOrder = order => !order.archived && !completed(order) && order.status !== 'Отменён';
export const reminds = order => activeOrder(order) && order.status !== 'Приостановлен';
export const dueLabel = (order, today = samaraDay()) => {
  const day = order.dueDate;
  if (!day || !reminds(order)) return printDay(day);
  const label = day < today ? 'Просрочен' : day === today ? 'Сегодня' : day === shiftDay(today, 1) ? 'Завтра' : '';
  return (label ? label + ' · ' : '') + printDay(day);
};
