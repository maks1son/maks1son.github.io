// Изолированный DOM-сборщик: без запросов, переходов, доступа к хранилищам
// и к коду сайта. Бизнес-правила и нормализация остаются в РусОценке.
(() => {
  'use strict';
  const { forPage, publicLink, blocked } = globalThis.RusOcenkaSources;
  const clean = value => String(value ?? '').replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, ' ')
    .replace(/\s+/gu, ' ').trim();
  const ignore = /(?:^|[\s_:.\/-])(?:promo|ads?|advert\w*|banner|recommended|recommend\w*|similar|related|mortgage|credit|monthly|installment|contacts?|seller|agent|author|phone|mobile|whatsapp|telegram|email|profile|private|social|share-button|old|oldprice|previous|crossed|discount|strik\w*|menu|toolbar|sidebar|footer|pagination|breadcrumbs?)(?:$|[\s_:.\/-])/iu;
  const contact = /@|(?:^|[^\d])(?:(?:\+?[78][\s().–-]*)?(?:\d[\s().–-]*){9}\d|\+(?:\d[\s().–-]*){7,14}\d)(?!\d)|(?:e-?mail|телефон|позвон|звоните|контакт|пишите|менеджер|продавец|ри[еэ]лтор|ватсап|вайбер|телеграм|whatsapp|telegram|viber|(?:^|\s)тел[.:\s]|(?:^|\s)агент[:\s]|(?:https?|tel|mailto):|www\.|wa\.me|t\.me\/)/iu;
  const confidential = /(?:\b(?:password|token|secret|cookie|session|bearer|auth|api_key)\b|паспорт|пароль|личн(?:ый кабинет|ые данные)|снилс|собственник\s*[:=]|(?:^|\s)(?:фио|инн|окпо)\s*[:=]|кв(?:артира)?\.?\s*№\s*\d|для связи|позвоните|обращайтесь|\[\s*(?:at|собака)\s*\])/iu;
  const noise = /(?:ипотек|в\s+месяц|\/\s*мес|ежемес|плат[её]ж|рассрочк|кредит|старая\s+цена|прежняя\s+цена|реклама|рекламн|похожие\s+(?:объявления|предложения|квартиры)|смотрите\s+также)/iu;
  const unit = /(?:\/|за)\s*(?:1\s*)?(?:м\s*[²2]|кв\.?\s*м|(?:квадратный\s+)?метр)/iu;
  const money = /\d\s*(?:₽|р[.]|руб|млн|миллион|тыс[.])/iu;
  const property = /квартир|студи[яию]|комнат|комн[.]|[1-9]\s*[-–]?\s*к[.\s,]|м\s*[²2]|кв\.?\s*м\b|дом[а\s,.:]|доля|прода[её]тся|продаю|сда[её]тся/iu;
  const attributes = /(?:этаж|площад|постро|стен|лифт|ремонт|район|город|дом|лоджи|балкон|санузел|кухн|жил[ао]|продаж|аренд|целиком|дол[яию]|материал|объект|отделк|кирпич|панел|широта|долгота|точность|координат)/iu;
  const address = /^(?:адрес|расположение|местоположение)\s*[:=]|(?:^|\s)(?:ул(?:ица|[.])|бульвар|шоссе|проспект|переулок|б-р|пр-т)\s*/iu;
  const date = /^(?:опубликовано|обновлено|размещено|дата публикации|цена изменена)\s*[:=]?/iu;
  const fields = ['price', 'unitPrice', 'address', 'date', 'description', 'title', 'attributes'];
  const action = 'Используйте разрешённый текст, снимок или файл в штатном импорте.';
  const stop = error => ({ items: [], cards: 0, error: error + ' ' + action });
  const safe = text => !!text && !contact.test(text) && !confidential.test(text) && !noise.test(text) && !/[<>]/u.test(text);

  function checks(page) {
    if (blocked(page.hostname)) return stop('Для площадки нет подтверждённого разрешения на сбор. Режим выключен.');
    if (!publicLink(page.href, page) || !/^[a-z0-9.-]+$/.test(page.hostname)) return stop('Нет доступа к этой странице или ссылка содержит служебные данные.');
    if (!document.body) return stop('Страница ещё не загружена.');
    if (document.getElementsByTagName('*').length > 50000)
      return stop('Слишком большая страница. Откройте отдельное объявление.');
    const direct = [...document.body.childNodes].slice(0, 24)
      .filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data.slice(0, 240)).join(' ');
    const headline = [document.title.slice(0, 200), direct,
      ...Array.from(document.querySelectorAll('h1,h2,[role="alert"],.notice,.error,body>p,main>p')).slice(0, 12)
      .map(e => e.innerText?.slice(0, 200))].join(' ');
    if (/капч|captcha|проверка на робота|подтвердите, что вы человек|я не робот|вы не робот|проверка браузера|проверка безопасности|введите код с картинки|слишком много запросов|доступ (?:ограничен|запрещ[её]н)|access denied|too many requests|403 forbidden|ошибка 429/iu.test(headline) ||
      document.querySelector('iframe[src*="captcha" i],.g-recaptcha,[data-captcha],[id*="captcha" i],.captcha'))
      return stop('Сайт ограничил доступ или требует CAPTCHA. Сбор остановлен.');
    if (/личный кабинет|мои объявления|мои сообщения|войдите в аккаунт|необходима авторизация|требуется авторизация|вход в аккаунт|вход в систему|авторизуйтесь|sign in/iu.test(headline) ||
      document.querySelector('input[type="password"],[autocomplete="one-time-code"]'))
      return stop('Личные страницы и страницы входа не поддерживаются.');
    if (/сайт недоступен|не удалось загрузить|ошибка загрузки|страница не найдена|ошибка (?:40[134]|5\d\d)|service unavailable|not found|bad gateway/iu.test(headline))
      return stop('Не удалось загрузить открытую страницу.');
    return null;
  }

  // У исключённого поддерева не читаем текст вообще. Кэш только на один снимок:
  // виртуальные карточки меняют видимость и содержимое на том же элементе.
  function exclusions(rules) {
    const cache = new WeakMap();
    return function skip(node) {
      if (!node || node === document.documentElement) return false;
      if (cache.has(node)) return cache.get(node);
      const marker = ['class', 'id', 'data-marker', 'data-testid', 'data-name', 'aria-label']
        .map(key => (node.getAttribute(key) || '').slice(0, 240)).join(' ').replace(/([a-z])([A-Z])/g, '$1-$2');
      let hidden = node.matches(rules.skip) || ignore.test(marker) || skip(node.parentElement);
      if (!hidden) {
        const s = getComputedStyle(node);
        hidden = s.display === 'none' || s.visibility !== 'visible' || s.opacity === '0' ||
          s.contentVisibility === 'hidden' || s.textDecorationLine.includes('line-through');
      }
      cache.set(node, hidden);
      return hidden;
    };
  }

  function visibleLines(root, rules, skip) {
    const lines = [];
    let line = '', kind = '', count = 0;
    function flush() {
      const text = clean(line);
      if (safe(text) && text.length <= 2048) lines.push({ kind, text });
      line = '';
      kind = '';
    }
    function visit(node, inherited, depth) {
      if (++count > 1600 || lines.length >= 100 || depth > 30) return;
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.data.trim()) { if (line) line += ' '; return; }
        if (kind !== inherited) flush();
        kind = inherited;
        line += node.data.slice(0, 2049);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || skip(node)) return;
      if (node.tagName === 'BR') { flush(); return; }
      const own = fields.find(field => node.matches(rules[field]));
      const field = own || inherited;
      const boundary = own || !['inline', 'contents'].includes(getComputedStyle(node).display);
      if (boundary) flush();
      const when = node.tagName === 'TIME' && node.getAttribute('datetime');
      if (when && /^\d{4}-\d\d-\d\d/.test(when)) {
        const modified = node.getAttribute('itemprop') === 'dateModified' || /обновлено/iu.test(node.innerText);
        const published = node.getAttribute('itemprop') === 'datePublished' || /опубликовано|размещено/iu.test(node.innerText);
        if (modified || published) {
          lines.push({ kind: 'date', text: (modified ? 'Обновлено: ' : 'Опубликовано: ') + when.slice(0, 10) });
          return;
        }
      }
      for (const child of node.childNodes) {
        if (count > 1600 || lines.length >= 100) break;
        visit(child, field, depth + 1);
      }
      if (boundary) flush();
    }
    visit(root, '', 0);
    flush();
    return lines;
  }

  function linkFor(root, page, rules, skip) {
    const links = root.matches('a[href]') ? [root] : root.querySelectorAll('a[href]');
    const ranked = new Map();
    for (const el of links) {
      if (skip(el) || el.matches('[rel~="next"],[rel~="prev"],[download]')) continue;
      const url = publicLink(el.getAttribute('href'), page);
      if (!url || url === publicLink(page.href, page)) continue;
      const score = (el.matches(rules.link) || el.matches(rules.title) || el.closest(rules.title) ? 4 : 0) +
        (property.test(el.innerText?.slice(0, 300)) ? 2 : 0) + (/\/(?:offer|flat|listing|ad|realty|item|object)s?\/|[/?_-]\d{2,}/i.test(url) ? 1 : 0);
      ranked.set(url, Math.max(ranked.get(url) || 0, score));
    }
    const sorted = [...ranked.entries()].sort((a, b) => b[1] - a[1]);
    return sorted.length && (!sorted[1] || sorted[0][1] > sorted[1][1]) ? sorted[0][0] : '';
  }

  function rootsFor(page, rules, skip, mode) {
    const zone = document.querySelector('main,[role="main"]') || document.body;
    const matches = Array.from(zone.querySelectorAll(rules.card)).slice(0, 240).filter(node => !skip(node));
    // Не переносим цену соседа из общей обёртки нескольких карточек.
    const leaves = matches.filter(parent => !matches.some(child => parent !== child && parent.contains(child)));
    if (mode === 'listing') {
      if (leaves.length > 1) return [];
      return [leaves[0] || zone];
    }
    if (leaves.length) return leaves;
    const roots = new Set();
    for (const link of [...zone.querySelectorAll('a[href]')].slice(0, 400)) {
      if (skip(link) || !publicLink(link.getAttribute('href'), page)) continue;
      for (let node = link; node && node !== zone; node = node.parentElement) {
        if (node.querySelectorAll('a[href]').length > 2) break;
        if (node.parentElement.children.length > 1 && (node.tagName === 'TR' || node.tagName === 'LI' ||
          [...node.parentElement.children].some(el => el !== node && el.tagName === node.tagName &&
            (el.matches('a[href]') || el.querySelector('a[href]'))))) {
          roots.add(node);
          break;
        }
      }
    }
    return [...roots];
  }

  function asFacts(lines) {
    let title = '';
    const blocks = [];
    for (let i = 0; i < lines.length; i++) {
      let { kind, text } = lines[i];
      if (lines[i + 1] && /^[^\d:=]{2,52}:?$/u.test(text) && /^(?:этаж|площад|год |дом|кухн|общая|жилая|материал|ремонт|цена|стоимость|адрес|город|опубликовано|район|комнат|количество|широта|долгота|точность|источник координат)/iu.test(text)
        && !/[:=]/u.test(lines[i + 1].text)) text = text.replace(/:$/, '') + ': ' + lines[++i].text;
      if (text.length > 2048 || !safe(text)) continue;
      if (!title && (kind === 'title' || !kind && property.test(text) && !money.test(text))) {
        title = text.slice(0, 512);
        continue;
      }
      if (unit.test(text) && /\d/.test(text)) kind = 'unitPrice';
      else if (money.test(text)) kind = 'price';
      else if (date.test(text)) kind = 'date';
      else if (address.test(text)) kind = 'address';
      else if (kind === 'title' || !kind && (attributes.test(text) || property.test(text))) kind = 'attributes';
      if (kind && !blocks.some(b => b.kind === kind && b.text === text)) blocks.push({ kind, text });
      if (blocks.length >= 30) break;
    }
    return { title, blocks };
  }

  // Сверяем только цену объявления. Произвольные поля JSON, описания,
  // имена и контакты не копируем. Не запрашиваем @context, URL или скрипты.
  function rubles(value) {
    if (typeof value !== 'string' && typeof value !== 'number') return 0;
    const input = clean(value);
    if (!input || input.length > 64) return 0;
    const match = input.match(/^(?:(?:цена|стоимость)(?: объекта)?\s*[:=]?\s*)?(\d{1,9}|\d{1,3}(?: \d{3}){1,2})(?:[,.](\d{1,6}))?\s*(млн\.?|миллион(?:а|ов)?|т\s*\.\s*р\.?|тыс\.?)?\s*(?:₽|руб(?:\.|лей|ля)?|р\.|RUB)?$/iu);
    if (!match) return 0;
    const scale = !match[3] ? 1 : /^т/iu.test(match[3]) ? 1_000 : 1_000_000;
    const amount = Number(match[1].replace(/ /g, '')) * scale +
      Number((match[2] || '').padEnd(6, '0')) * scale / 1_000_000;
    return amount > 0 && amount <= 999_999_999 && Number.isInteger(amount) ? amount : 0;
  }

  function metadataPrices(page, mode, skip) {
    const byURL = new Map();
    const pageURL = publicLink(page.href, page);
    const canonical = document.head.querySelector('link[rel~="canonical"]')?.getAttribute('href');
    const pageMatches = mode === 'listing' && (!canonical || publicLink(canonical, page) === pageURL);
    if (mode === 'listing' && !pageMatches) return () => {};
    const add = (url, raw, currency) => {
      if (!url || (currency != null && (typeof currency !== 'string' || !/^(?:RUB|₽|руб\.?)$/iu.test(currency.trim())))) return;
      const price = rubles(raw);
      if (!price) return;
      if (!byURL.has(url)) byURL.set(url, new Set());
      byURL.get(url).add(price);
    };
    // A page-level OG price cannot describe individual cards in a list.
    if (pageMatches) {
      const head = key => document.head.querySelector('meta[property="' + key + '"]')?.content;
      const declared = head('og:url');
      if (declared ? publicLink(declared, page) === pageURL : !!canonical) {
        for (const prefix of ['product:price', 'og:price'])
          add(pageURL, head(prefix + ':amount'), head(prefix + ':currency'));
      }
    }

    // Only traverse schema.org listing structures, never recommendation,
    // agent, payment, seller, review or arbitrary nested properties.
    let budget = 256 * 1024, nodes = 0;
    const schema = value => typeof value === 'string' && /^https?:\/\/(?:www\.)?schema\.org\/?$/i.test(value);
    function walk(node, inherited, depth, isSchema) {
      if (!node || typeof node !== 'object' || depth > 7 || ++nodes > 600) return;
      if (Array.isArray(node)) {
        for (const child of node.slice(0, 100)) walk(child, inherited, depth + 1, isSchema);
        return;
      }
      if (node['@context'] != null) isSchema = schema(node['@context']);
      if (!isSchema) return;
      const advertised = node.url ?? node['@id'];
      const url = advertised == null ? inherited : publicLink(advertised, page);
      if (advertised != null && (!url || (inherited && url !== inherited))) return;
      const type = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
      const has = value => type.includes(value) || type.includes('https://schema.org/' + value);
      if (has('ItemList')) {
        walk(node.itemListElement, '', depth + 1, true);
      } else if (has('ListItem')) {
        walk(node.item, url, depth + 1, true);
      } else if (has('Apartment') || has('House') || has('Residence') ||
          has('RealEstateListing') || has('Product') || has('Offer')) {
        if (url && !node.unitCode && !node.unitText && !node.billingDuration &&
            !node.referenceQuantity && !node.priceType)
          add(url, node.price, node.priceCurrency);
        if (!has('Offer')) walk(node.offers, url, depth + 1, true);
      }
      if (node['@graph']) walk(node['@graph'], '', depth + 1, true);
    }
    for (const tag of [...document.querySelectorAll('script[type="application/ld+json" i]')].slice(0, 16)) {
      if (tag.src || (tag.parentElement !== document.head && skip(tag.parentElement))) continue;
      const raw = tag.textContent;
      if (!raw || raw.length > budget) continue;
      budget -= raw.length;
      try { walk(JSON.parse(raw), '', 0, false); } catch { /* malformed metadata is not evidence */ }
    }

    return (root, url, blocks, warnings) => {
      const declared = new Set(byURL.get(url) || []);
      // A microdata price must belong to this visible card, not to an
      // ad, struck-through amount, hidden subtree or another offer.
      for (const el of [...root.querySelectorAll('[itemprop~="price"][content]')].slice(0, 12)) {
        const scope = el.closest('[itemscope]');
        if (!scope || !root.contains(scope) || skip(el.tagName === 'META' ? el.parentElement : el) ||
            !/^https?:\/\/schema\.org\/(?:Apartment|Product|RealEstateListing|Offer|House|Residence)$/i.test(scope.getAttribute('itemtype') || '')) continue;
        const field = name => [...scope.querySelectorAll('[itemprop~="' + name + '"]')]
          .find(x => x.closest('[itemscope]') === scope);
        const link = field('url');
        if (link && publicLink(link.getAttribute('href') || link.getAttribute('content'), page) !== url) continue;
        const currency = field('priceCurrency');
        const code = currency?.getAttribute('content') || currency?.textContent;
        const price = rubles(el.getAttribute('content'));
        if (price && (!code || /^(?:RUB|₽|руб\.?)$/iu.test(code.trim()))) declared.add(price);
      }
      if (!declared.size) return;
      const visible = blocks.filter(b => b.kind === 'price').map(b => rubles(b.text)).filter(Boolean);
      if (visible.length !== 1) {
        warnings.push('Нет видимой цены или она неоднозначна. Метаданные не подставлены, проверьте сумму.');
        return;
      }
      const conflicts = [...declared].filter(price => price !== visible[0]);
      if (!conflicts.length) return;
      warnings.push('Цена в метаданных отличается от видимой. Проверьте обе суммы.');
      for (const amount of conflicts.slice(0, 32 - blocks.length))
        blocks.push({ kind: 'meta', text: 'Цена: ' + amount + ' ₽' });
    };
  }

  // Подписи и значения попадают в клиент в исходных единицах.
  // Специальный путь не пытается «догадаться» о цене по всему тексту сайта.
  function volgaRows(page, cfg, mode, limit, skip, comparePrice) {
    if (mode !== cfg.volga) return [];
    const rules = cfg.selectors, rows = [];
    const textOf = node => {
      if (!node || skip(node)) return '';
      const lines = visibleLines(node, rules, skip).map(line => line.text);
      return clean(lines.join(' '));
    };
    const single = mode === 'listing';
    const roots = [...document.querySelectorAll(single ? rules.offerTable : rules.card)]
      .slice(0, 100).filter(root => !skip(root) && !root.querySelector(single ? rules.offerTable : rules.card));
    // Если пропал блок с ценой, разрешена только одна узнаваемая
    // таблица карточки. Не подбираем цену по остальному тексту страницы.
    if (single && !roots.length) {
      for (const table of [...document.querySelectorAll('dl')].slice(0, 100)) {
        if (skip(table) || table.querySelector('dl')) continue;
        const labels = new Set([...table.querySelectorAll('dt')].slice(0, 48)
          .map(dt => textOf(dt).toLowerCase().replace(/:\s*$/u, '').trim()));
        if (['улица', 'город', 'комнат', 'площадь общая'].every(key => labels.has(key))) roots.push(table);
      }
    }
    if (single && roots.length !== 1) return [];
    for (const root of roots) {
      const titleNode = single ? document.querySelector(rules.offerTitle) : root.querySelector(rules.title);
      const url = single ? publicLink(page.href, page) : publicLink(titleNode?.closest('a[href]')?.getAttribute('href'), page);
      if (!url || globalThis.RusOcenkaPermissions.volgaURL(url) !== 'listing') continue;
      // Do not take a monetary value from <title> or a heading: some
      // headings display prices in different units than the actual offer.
      const title = textOf(titleNode).split(/\s*(?:(?:цена|стоимость)(?!\p{L})|за\s+[\d\s,.]+\s*(?:руб|₽|т\.р\.))/iu)[0].slice(0, 512);
      if (!safe(title) || money.test(title)) continue;
      const blocks = [], warnings = [];
      const push = (kind, text) => {
        if (safe(text) && text.length <= 2048 && blocks.length < 28) blocks.push({ kind, text });
      };
      const pairs = new Map();
      for (const dt of [...root.querySelectorAll(single ? 'dt' : rules.labels)].slice(0, 48)) {
        const label = textOf(dt).replace(/:\s*$/u, '').trim();
        if (!/^(?:площадь(?: общая| жилая| кухни)?|комнат|цена за м[²2]|этаж|план\s*\/\s*стены|год постройки|ремонт|материал стен|планировка|санузел|балкон|состояние|дата подачи|дата редактирования|город|район|улица|номер дома)$/iu.test(label)) continue;
        const dd = dt.nextElementSibling;
        if (!dd || dd.tagName !== 'DD' || (single && dt.closest('dl') !== root)) continue;
        const value = textOf(dd);
        if (!value || /^[-–—]+$/.test(value) || !safe(value)) continue;
        const key = label.toLowerCase();
        if (pairs.has(key) && pairs.get(key).value !== value) {
          pairs.set(key, { label, value: '' });
          if (!warnings.length) warnings.push('Повторяющиеся характеристики расходятся. Сверьте с первоисточником.');
        } else pairs.set(key, { label, value });
      }
      const read = key => pairs.get(key)?.value || '';
      const addDate = (label, text) => {
        const when = text.match(/\b(?:\d{2}\.\d{2}\.\d{4}|\d{4}-\d{2}-\d{2})\b/u)?.[0];
        if (when) push('date', label + ': ' + when);
      };
      if (!/аренд|сда[ёе]тся|сдам/iu.test(title)) push('attributes', 'Продажа квартиры');
      if (single) {
        if (read('город') && !/^(?:г\.\s*)?тольятти$/iu.test(read('город'))) continue;
        if (read('улица')) {
          const house = read('номер дома');
          const line = ['г. Тольятти', read('район'), read('улица'),
            house && (/^д(?:ом|[.])\s*/iu.test(house) ? house : 'д. ' + house)].filter(Boolean);
          push('address', line.join(', '));
        }
      } else {
        const place = root.querySelector(rules.address);
        const first = place && !skip(place) && visibleLines(place, rules, skip)[0]?.text;
        if (first && !/^Квартиры?\s*\d*$/iu.test(first))
          push('address', /тольятти/iu.test(first) ? first : 'г. Тольятти, ' + first);
      }
      const prices = [...root.querySelectorAll(rules.price)].filter(node => !skip(node));
      const price = prices.length === 1 ? textOf(prices[0]) : '';
      if (/\d/u.test(price) && !unit.test(price)) push('price', price);
      else warnings.push('Цена отсутствует или неоднозначна. Сверьте с первоисточником.');
      for (const [key, { label, value }] of pairs) {
        if (!value || /^(?:город|район|улица|номер дома|дата подачи|дата редактирования)$/u.test(key)) continue;
        push(unit.test(label) ? 'unitPrice' : 'attributes', label + ': ' + value);
      }
      if (single) {
        addDate('Опубликовано', read('дата подачи'));
        addDate('Обновлено', read('дата редактирования'));
      } else addDate('Обновлено', textOf(root.querySelector(rules.date)));
      if (!blocks.length) continue;
      comparePrice(root, url, blocks, warnings);
      rows.push({ source: cfg.source, externalId: new URL(url).pathname.match(/realty(\d+)/)?.[1],
        url, title, blocks, ...(warnings.length ? { warnings } : {}) });
      if (rows.length >= limit) break;
    }
    return rows;
  }

  function snapshot(page, cfg, mode, limit) {
    const { selectors: rules } = cfg;
    const skip = exclusions(rules);
    const comparePrice = metadataPrices(page, mode, skip);
    if (cfg.volga) return volgaRows(page, cfg, mode, limit, skip, comparePrice);
    const roots = rootsFor(page, rules, skip, mode);
    const rows = [];
    for (const root of roots.slice(0, limit * 2)) {
      const url = mode === 'listing' ? publicLink(page.href, page) : linkFor(root, page, rules, skip);
      if (!url) continue;
      const { title, blocks } = asFacts(visibleLines(root, rules, skip));
      // Неполное предложение остаётся на ручной проверке. Возвращаем
      // только уже выделенный заголовок; не заимствуем цену у соседа.
      if (!blocks.length && property.test(title) && /\d[.,\d]*\s*м[²2]/iu.test(title) &&
          (mode === 'list' || root.matches(rules.card) || root.querySelector(rules.title))) {
        blocks.push({ kind: 'title', text: title });
      }
      if (!blocks.length || !(property.test(title) || blocks.some(b => property.test(b.text) || b.kind === 'address'))) continue;
      if (blocks.filter(b => b.kind === 'price').length > 1 && roots.length === 1 && !root.matches(rules.card)) continue;
      const id = root.getAttribute('data-offer-id') || root.getAttribute('data-listing-id') ||
        (cfg.known && new URL(url).pathname.match(/\/offer\/(\d+)\.html$/i)?.[1]);
      const warnings = cfg.known ? [] : ['Универсальный разбор. Сверьте границы объявления и поля с оригиналом.'];
      if (blocks.length === 1 && blocks[0].kind === 'title')
        warnings.push('Виден только заголовок. Проверьте цену и адрес в источнике.');

      comparePrice(root, url, blocks, warnings);
      rows.push({ source: cfg.source, ...(safe(id) && /^[a-z0-9_.-]{1,96}$/i.test(id) ? { externalId: id } : {}),
        url, title, blocks, ...(warnings.length ? { warnings } : {}) });
      if (rows.length >= limit) break;
    }
    return rows;
  }

  // Идентификатор наблюдения независим от разметки и позиции в выдаче.
  // Это не средство проверки целостности и не ключ постоянной библиотеки.
  function observation(batchId, row) {
    const key = JSON.stringify([batchId, row.source, row.externalId || row.url,
      row.blocks.find(b => b.kind === 'price')?.text.replace(/\s+/g, '') || '']);
    let a = 0x811c9dc5, b = 0x9e3779b9;
    for (const ch of key) {
      a = Math.imul(a ^ ch.charCodeAt(0), 0x01000193);
      b = Math.imul(b ^ ch.charCodeAt(0), 0x85ebca6b);
    }
    return 'obs-' + (a >>> 0).toString(36) + '-' + (b >>> 0).toString(36);
  }

  globalThis.RusOcenkaExtract = async function extract({ batchId, mode, limit = 25 } = {}) {
    if (!['list', 'listing'].includes(mode) || !/^[a-z0-9_:.~-]{1,96}$/i.test(batchId || '') ||
        !Number.isInteger(limit) || limit < 1 || limit > 50) return stop('Проверьте параметры сбора.');
    const page = new URL(location.href);
    const cfg = forPage(page);
    if (cfg.volga && mode !== cfg.volga) return stop('Выберите режим, соответствующий открытому разделу: карточка или выдача.');
    if (cfg.volga) limit = Math.min(limit, 10);
    const found = new Map();
    const started = performance.now();
    const duration = cfg.volga ? 0 : mode === 'list' ? 1150 : 240;
    do {
      if (location.href !== page.href) return stop('Страница сменилась во время сбора.');
      const failure = checks(page);
      if (failure) return failure;
      const counts = new Map();
      for (const row of snapshot(page, cfg, mode, limit)) {
        const sequence = (counts.get(row.url) || 0) + 1;
        counts.set(row.url, sequence);
        const key = row.url + '\n' + sequence;
        found.set(key, row);
        if (found.size >= limit) break;
      }
      if (found.size >= limit || performance.now() - started >= duration) break;
      await new Promise(resolve => setTimeout(resolve, 120));
    } while (true);
    const unique = new Map();
    const capturedAt = new Date().toISOString();
    let size = 0;
    for (const row of found.values()) {
      const itemId = observation(batchId, row);
      const previous = unique.get(itemId);
      // Сверка на одной из повторных карточек не должна теряться при
      // удалении дубля. Оставляем весь её набор, не склеивая поля.
      if (previous && (!row.blocks.some(block => block.kind === 'meta') ||
          previous.blocks.some(block => block.kind === 'meta'))) continue;
      const item = { itemId, capturedAt, ...row };
      const bytes = value => new TextEncoder().encode(JSON.stringify(value)).length + 1;
      size += bytes(item) - (previous ? bytes(previous) : 0);
      if (size > 240 * 1024) break;
      unique.set(itemId, item);
    }
    const next = cfg.canPaginate && mode === 'list' && publicLink(document.querySelector(cfg.selectors.next)?.getAttribute('href'), page);
    const warning = mode === 'list' && found.size >= limit || size > 240 * 1024 ? 'Достигнут предел одной страницы. Проверены не все карточки.' :
      !cfg.known && unique.size ? 'Универсальный разбор: проверьте границы и данные каждого объявления.' : '';
    if (!unique.size && mode === 'listing') return stop('Не удалось выделить одну карточку. Откройте само объявление.');
    return { cards: found.size, items: [...unique.values()], ...(next ? { next } : {}), ...(warning ? { warning } : {}) };
  };
})();
