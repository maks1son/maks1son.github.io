// Синтетические данные одинаковы на двух сборках. Никаких запросов к сервисам.
import { createHash } from 'node:crypto';
import { createNewCase } from '../src/night/cases.js';

export const loadSize = Object.freeze({
  cases: 500, orders: 1000, employees: 50, events: 10000, listings: 20000, photos: 40,
});
const instant = '2026-12-10T08:30:00.000Z';
const day = instant.slice(0, 10);
const employee = i => i % 50 ? 'emp_qa' + (i % 50) : 'emp_anna';
const each = (count, f) => Array.from({ length: count }, (_, i) => f(i));
const num = i => String(i).padStart(4, '0');

export function workload() {
  const cases = each(loadSize.cases, i => {
    const row = createNewCase({
      id: 'case_qa_' + i, number: 'QA-' + num(i), assignedTo: employee(i),
      status: ['В работе', 'Черновик', 'Готов'][i % 3],
      address: 'Тольятти, Тестовая, д. ' + i,
      client: 'Заказчик ' + i, rooms: i % 4 + 1, area: 40 + i % 85,
      floor: i % 9 + 1, totalFloors: 9, cadastralNumber: '63:09:0102000:' + (i + 7000),
      createdAt: instant, updatedAt: instant, valuationDate: day, reportDate: day,
    });
    row.orderId = 'order_qa_' + i;
    return row;
  });
  const orders = each(loadSize.orders, i => {
    const id = 'order_qa_' + i, caseId = cases[i]?.id || null;
    const employeeId = caseId ? employee(i) : null;
    const events = [{ id: 'c_' + i, type: 'created', orderId: id, caseId: null,
      employeeId: 'emp_anna', at: instant, payload: {} }];
    if (caseId) events.push(
      { id: 'a_' + i, type: 'taken', orderId: id, caseId: null, employeeId, at: instant, payload: {} },
      { id: 'l_' + i, type: 'linked', orderId: id, caseId, employeeId, at: instant, payload: {} },
    );
    return {
      id, operationId: 'op_qa_' + i, revision: events.length, events, number: 'ORD-' + num(i),
      source: 'Тест', address: cases[i]?.objectData.address || 'Тольятти, Тестовая, д. ' + i,
      receivedDate: day, dueDate: '2026-12-' + (11 + i % 19), dueRevision: 1,
      priority: ['Обычный', 'Повышенный', 'Срочный'][i % 3],
      status: caseId ? 'В работе' : 'Новый', employeeId, caseId,
      acceptedAt: caseId ? instant : null, completedAt: null, createdAt: instant, updatedAt: instant,
    };
  });
  const events = each(loadSize.events, i => {
    const row = cases[i % cases.length];
    return { id: 'ev_qa_' + i, timestamp: new Date(Date.parse(instant) - 60000 * i).toISOString(),
      employeeId: row.assignedTo, caseId: row.id, caseNumber: row.number, actionType: 'save_object',
      label: 'Сохранён объект' };
  });
  return {
    rosocenka_initialized_v2: '1',
    rosocenka_active_case_id_v4: cases[0].id,
    rosocenka_profile_v1: JSON.stringify({ employeeId: 'emp_anna', role: 'manager' }),
    rosocenka_cases_v4: JSON.stringify(cases),
    rosocenka_activity_v1: JSON.stringify({ metricsVersion: 1, events, timeByDayEmp: {} }),
    rusocenka_orders_v1: JSON.stringify({ version: 1, orders, tasks: [], preferences: {}, alerts: [] }),
  };
}

// Выполняется только в памяти свежего профиля. БД и индексы создаёт само приложение.
export async function insertListings(count) {
  const open = indexedDB.open('rusocenka_listings');
  const db = await new Promise((ok, fail) => {
    open.onsuccess = () => ok(open.result);
    open.onerror = () => fail(open.error);
  });
  try {
    const rows = () => new Promise((ok, fail) => {
      const req = db.transaction('listings').objectStore('listings').getAll();
      req.onsuccess = () => ok(req.result);
      req.onerror = () => fail(req.error);
    });
    const initial = await rows();
    const isExample = row => row.demo === true && !row.manual;
    if (initial.length > 250 || initial.some(row => !isExample(row))) {
      throw Error('Ожидался пустой рабочий профиль; допускаются только встроенные примеры');
    }
    // Учебные образцы остаются нетронутыми и не входят в целевой рабочий объём.
    const demo = initial.length;
    const when = '2026-12-01T10:00:00.000Z', day = when.slice(0, 10);
    const add = count;
    for (let first = 0; first < add; first += 500) {
      const tx = db.transaction('listings', 'readwrite');
      const done = new Promise((ok, fail) => {
        tx.oncomplete = ok;
        tx.onabort = tx.onerror = () => fail(tx.error || Error('IndexedDB: транзакция не завершена'));
      });
      const store = tx.objectStore('listings');
      for (let i = first; i < Math.min(add, first + 500); ++i) {
        const serial = String(i).padStart(12, '0');
        const address = 'Тольятти, Синтетическая, ' + (10000 + i);
        const sourceKey = 'synthetic/' + i;
        const observation = {
          id: 'o_11111111-2222-4333-8444-' + serial, source: 'Синтетика', sourceKey, address,
          priceKind: 'offer', price: 3500000 + (i % 1000) * 3500, area: 38 + i % 82,
          rooms: i % 4 + 1, floor: i % 14 + 1, totalFloors: 14, observedAt: day, observedVia: 'recorded',
          wallMaterial: ['панель', 'кирпич', 'монолит'][i % 3],
          mapLocation: { coordinates: [49.20 + (i % 200) / 1000, 53.46 + Math.floor(i / 200) / 1000],
            precision: 'manual', confirmed: true, source: 'Синтетика', at: when, addressKey: address.toLowerCase() },
        };
        store.add({ id: 'l_11111111-2222-4333-8444-' + serial,
          createdAt: when, updatedAt: when, observedAt: day, manual: true, demo: false, keys: ['s:' + sourceKey],
          observations: [observation], origins: [], linkedIds: [], mergedInto: null });
      }
      await done;
    }
    const final = await rows();
    const working = final.filter(row=>!isExample(row));
    if (working.some(row=>row.demo !== false || row.manual !== true ||
      !row.id.startsWith('l_11111111-2222-4333-8444-'))) throw Error('Смешаны рабочая фикстура и примеры');
    return { count: working.length, demo, total:final.length, inserted:add };
  } finally { db.close(); }
}

export function photos(count) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 960;
  const g = canvas.getContext('2d');
  return Array.from({ length: count }, (_, i) => {
    g.fillStyle = 'hsl(' + (i * 9) + ' 20% 44%)';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = '56px sans-serif';
    g.fillStyle = 'white';
    g.fillText('Осмотр · ' + (i + 1), 60, 110);
    return canvas.toDataURL('image/jpeg', 0.84).split(',')[1];
  });
}
export function digest(data) {
  return createHash('sha256').update(JSON.stringify([data, loadSize]))
    .update(insertListings.toString()).update(photos.toString()).digest('hex');
}
export function stats(times) {
  const sorted = [...times].sort((a,b) => a - b);
  const count = sorted.length;
  if (!count) return { count };
  const mid = Math.floor(count / 2);
  return {
    count, median: count % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
    ...(count >= 20 ? { p95: sorted[Math.ceil(.95 * count) - 1] } : {}),
    min: sorted[0], max: sorted.at(-1), samples: times,
  };
}
