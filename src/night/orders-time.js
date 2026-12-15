// Организационные сроки — календарные даты в Самаре, журнал — точные моменты в UTC.
const zone = 'Europe/Samara';
const formatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFormatter = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, hour:'2-digit', minute:'2-digit', hourCycle:'h23' });
const dateTime = new Intl.DateTimeFormat('ru-RU', {
  timeZone: zone, dateStyle: 'short', timeStyle: 'short',
});
export const samaraDay = (instant = Date.now()) => formatter.format(new Date(instant));
export const samaraTime = (instant = Date.now()) => timeFormatter.format(new Date(instant));
export const when = instant => instant && Number.isFinite(Date.parse(instant)) ? dateTime.format(new Date(instant)) : '—';
export const validDay = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
export const printDay = day => validDay(day) ? day.split('-').reverse().join('.') : 'Без срока';
export const shiftDay = (day, delta) => new Date(Date.parse(day) + delta * 86400000).toISOString().slice(0, 10);
export const weekStart = day => shiftDay(day, -((new Date(day).getUTCDay()+6)%7));
export const isBusinessDay = (day, calendar = {}) => calendar[day]
  ? calendar[day] === 'work' : ![0,6].includes(new Date(day).getUTCDay());
export function addBusinessDays(day, offset, calendar = {}) {
  if (!validDay(day) || !Number.isInteger(offset) || Math.abs(offset) > 366) throw new Error('Проверьте дату и число рабочих дней (до 366).');
  let left = Math.abs(offset);
  while (left) {
    day = shiftDay(day, Math.sign(offset));
    if (isBusinessDay(day, calendar)) left--;
  }
  return day;
}
export const completed = order => ['Готов', 'Передан заказчику'].includes(order.status);
export const activeOrder = order => !order.archived && !completed(order) && order.status !== 'Отменён';
export const reminds = order => activeOrder(order) && order.status !== 'Приостановлен';
export const dueLabel = (order, today = samaraDay()) => {
  const day = order.dueDate;
  if (!day || !reminds(order)) return printDay(day);
  const label = day < today ? 'Просрочен' : day === today ? 'Сегодня' : day === shiftDay(today, 1) ? 'Завтра' : '';
  return (label ? label + ' · ' : '') + printDay(day);
};

export function splitWorkInterval(fromMs, seconds) {
  const end = fromMs + seconds * 1000, result = [];
  if (!(seconds > 0) || !Number.isFinite(end) || !Number.isFinite(fromMs)) return result;
  while (fromMs < end) {
    const day = samaraDay(fromMs);
    const boundary = Date.parse(shiftDay(day, 1) + 'T00:00:00+04:00');
    const until = Math.min(end, boundary);
    if (until <= fromMs) break;
    result.push({ day, seconds: (until - fromMs)/1000 });
    fromMs = until;
  }
  return result;
}
