// Одна политика для popup, worker и изолированного скрипта. Наличие разметки,
// ссылки или временного activeTab не является разрешением на сбор.
// Здесь нет адресов перехода; фоновый переход разрешён только очередью
// по двум фиксированным адресам после отдельного запроса доступа.
(() => {
  'use strict';
  const blocked = Object.freeze({mode:'blocked',note:
    'Программный сбор на этой площадке без согласования запрещён, даже на открытой вкладке. Используйте штатный импорт только разрешённых материалов.'});
  const pending = Object.freeze({mode:'pending',note:
    'Разрешение на программный сбор этой площадки не подтверждено. Используйте штатный импорт только разрешённых материалов.'});
  const manual = Object.freeze({mode:'manual',note:
    'Только открытая публичная страница, если правила источника разрешают программное извлечение.'});
  const fixture = Object.freeze({mode:'fixture',note:'Учебный каталог, синтетические данные.'});
  const volga = Object.freeze({mode:'volgainfo',note:
    'Волга-Инфо · только если у вас есть право на использование. До 10 карточек, без переходов. Сохраните прямую ссылку на источник.'});
  function volgaURL(value) {
    if (typeof value !== 'string') return '';
    if (value === 'https://volgainfo.net/togliatti/kvartiryi/' ||
        value === 'https://volgainfo.net/togliatti/kvartiryi/2komn') return 'list';
    if (/^https:\/\/volgainfo\.net\/togliatti\/kvartiryi\/realty[0-9]{1,16}$/u.test(value)) return 'listing';
    return '';
  }
  const rules = Object.freeze([
    [['cian.ru','realty.yandex.ru','realty.ya.ru','realty.yandex.com','realty.yandex.kz','realty.yandex.by'],blocked],
    [['avito.ru','domclick.ru','volga-info.ru','volgainfo.ru','volgainfo.net'],pending],
  ]);
  function policy(hostname) {
    if (typeof hostname !== 'string') return pending;
    const host = hostname.toLowerCase().replace(/\.+$/u,'');
    if (hostname.toLowerCase() === 'volgainfo.net') return volga;
    if (host === '127.0.0.1' || host === 'localhost') return fixture;
    if (!host || host.length>253 || !/^[a-z0-9.-]+$/.test(host)) return pending;
    for (const [domains,rule] of rules)
      if (domains.some(domain => host === domain || host.endsWith('.'+domain))) return rule;
    return manual;
  }
  globalThis.RusOcenkaPermissions = Object.freeze({
    policy, volgaURL, blocked:hostname => ['blocked','pending'].includes(policy(hostname).mode),
  });
})();
