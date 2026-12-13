import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStoredCases,
  addLocalAppraiser, loadLocalMembers, getResolvedTeamMembers, createWorkspaceBackup, restoreWorkspaceBackup,
  saveCases,
  deleteCaseById,
  resetAllCases,
  getPeriodicRefs,
  savePeriodicRefs,
  resetPeriodicRefs,
  getUserSettings,
  saveUserSettings,
  resetUserSettings,
  STORAGE_KEYS,
} from '../src/storage.js';

function installMockBrowser({ failOnSet = false } = {}) {
  const store = new Map();
  const events = [];

  const localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, val) => {
      if (failOnSet) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      store.set(key, String(val));
    },
    removeItem: key => store.delete(key),
    clear: () => store.clear(),
  };

  globalThis.CustomEvent = class MockCustomEvent {
    constructor(type, init = {}) {
      this.type = type;
      this.detail = init.detail;
    }
  };

  globalThis.window = {
    localStorage,
    dispatchEvent: evt => {
      events.push(evt);
      return true;
    },
  };

  return { store, events };
}

function uninstallMockBrowser() {
  delete globalThis.window;
  delete globalThis.CustomEvent;
}

test('storage: удаление всех дел не воскрешает демо-дела при повторной загрузке', () => {
  const { store } = installMockBrowser();
  try {
    // 1. Первый запуск создаёт демо-дела и ставит флаг инициализации
    const initial = getStoredCases();
    assert.ok(initial.length >= 3, 'При первом запуске создаются демо-дела');
    assert.equal(store.get(STORAGE_KEYS.INITIALIZED), '1');

    // 2. Удаляем все дела по одному
    let current = initial;
    for (const c of initial) {
      current = deleteCaseById(current, c.id);
    }
    assert.equal(current.length, 0);

    // 3. Повторное чтение после перезагрузки страницы должно вернуть [], а не демо-дела
    const reloaded = getStoredCases();
    assert.deepEqual(reloaded, [], 'Пустой реестр не должен воскрешать демо-дела');

    // 4. Явный сброс возвращает эталонные дела
    const reset = resetAllCases();
    assert.ok(reset.length >= 3);
  } finally {
    uninstallMockBrowser();
  }
});

test('storage: ошибка localStorage возвращает ok:false и отправляет событие rosocenka:cases-save-error', () => {
  const { events } = installMockBrowser({ failOnSet: true });
  try {
    const res = saveCases([{ id: 'x' }]);
    assert.equal(res.ok, false);
    assert.match(res.error, /Недостаточно места/);
    assert.ok(events.some(e => e.type === 'rosocenka:cases-save-error'), 'Должно быть отправлено событие ошибки сохранения');
    assert.ok(!events.some(e => e.type === 'rosocenka:cases-saved'), 'Не должно отправляться событие успешного сохранения');
  } finally {
    uninstallMockBrowser();
  }
});

test('storage: периодические справочники зелёной зоны сохраняются и сбрасываются', () => {
  installMockBrowser();
  try {
    const initial = getPeriodicRefs();
    assert.ok(initial.companyPolicy.includes('Альфа Страхование'));

    savePeriodicRefs({
      macroPeriod: 'в декабре 2026 года',
      cityOverviews: { Самара: 'Новый обзор Самары' },
    });
    const updated = getPeriodicRefs();
    assert.equal(updated.macroPeriod, 'в декабре 2026 года');
    assert.equal(updated.cityOverviews['Самара'], 'Новый обзор Самары');
    assert.ok(updated.cityOverviews['Сызрань'], 'Остальные города Самарской области сохраняются при частичном обновлении');

    const afterReset = resetPeriodicRefs();
    assert.equal(afterReset.macroPeriod, 'в июле 2026 года');
  } finally {
    uninstallMockBrowser();
  }
});

test('storage: персональные настройки темы, шрифта и параметров оценки сохраняются и сбрасываются', () => {
  installMockBrowser();
  try {
    const initial = getUserSettings();
    assert.equal(initial.theme, 'light');
    assert.equal(initial.fontSize, 'large');

    saveUserSettings({ theme: 'dark', fontSize: 'xlarge', defaultCity: 'Самара', highContrast: true });
    const updated = getUserSettings();
    assert.equal(updated.theme, 'dark');
    assert.equal(updated.fontSize, 'xlarge');
    assert.equal(updated.defaultCity, 'Самара');
    assert.equal(updated.highContrast, true);

    const afterReset = resetUserSettings();
    assert.equal(afterReset.theme, 'light');
    assert.equal(afterReset.fontSize, 'large');
  } finally {
    uninstallMockBrowser();
  }
});

test('storage: ошибка чтения/парсинга не перезаписывает данные демо-делами, а saveCases без localStorage возвращает ok:false', () => {
  const { store, events } = installMockBrowser();
  try {
    store.set('rosocenka_cases_v4', '{broken-json');
    const loaded = getStoredCases();
    assert.deepEqual(loaded, []);
    assert.equal(store.get('rosocenka_cases_v4'), '{broken-json', 'Исходные данные в localStorage не должны быть перезаписаны демо-набором');
    assert.ok(events.some(e => e.type === 'rosocenka:cases-load-error'));
  } finally {
    uninstallMockBrowser();
  }

  const noStorageRes = saveCases([{ id: 'x' }]);
  assert.equal(noStorageRes.ok, false);
});

test('локальный оценщик сохраняется в резервной копии и не дублируется', () => {
  installMockBrowser();
  try {
    const member = addLocalAppraiser(' Петров  Иван Сергеевич ');
    assert.throws(() => addLocalAppraiser('петров Иван Сергеевич'), /уже есть/);
    const backup = createWorkspaceBackup();
    window.localStorage.clear();
    loadLocalMembers();
    assert.ok(!getResolvedTeamMembers().some(m => m.id === member.id));
    restoreWorkspaceBackup(backup);
    loadLocalMembers();
    assert.deepEqual(getResolvedTeamMembers().filter(m => m.id === member.id), [member]);
  } finally {
    window.localStorage.clear();
    loadLocalMembers();
    uninstallMockBrowser();
  }
});
