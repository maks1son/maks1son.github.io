// Загружается только по запросу в ISOLATED world вместе с extract.js.
// Схемы families действуют только на учебном стенде. Права — в permissions.js.
(() => {
  'use strict';
  const families = {
    avito: {
      card: '[data-marker="item"]', title: '[data-marker="item-title"]',
      price: '[data-marker="item-price"]', address: '[data-marker="item-address"]'
    },
    cian: {
      card: '[data-name="CardComponent"]', title: '[data-name="TitleComponent"],[data-name="HeaderDefault"]',
      price: '[data-name="PriceInfo"]', address: '[data-name="GeoLabel"]'
    },
    domclick: {
      card: '[data-testid="offer-card"]', title: '[data-testid="offer-title"]',
      price: '[data-testid="offer-price"]', address: '[data-testid="offer-address"]'
    },
    volgainfo: {
      card: 'tr.realty', title: 'td.title', price: 'td.price', address: 'td.address'
    },
    yandex: {
      card: '.OffersSerpItem', title: '.OffersSerpItem__title',
      price: '.OffersSerpItem__price', address: '.OffersSerpItem__address'
    }
  };
  // Выдача квартир в Тольятти. Отдельный профиль разметки без запросов
  // карточек, изображений или страниц пагинации. Только видимые поля.
  const volgaList = {
    card: 'div.property-height.property',
    link: '.info header a[href^="/togliatti/kvartiryi/realty"]',
    title: '.info header a[href^="/togliatti/kvartiryi/realty"] h3',
    address: '.info header figure', price: '.tag.price', date: 'figure.type',
    labels: '.info dl dt',
    offerTitle: 'header.property-title > h1',
    offerTable: 'dl:has(dd .tag.price)'
  };
  const common = {
    card: 'article,[data-offer-id],[data-listing-id],[data-card],[itemprop="itemListElement"],[role="listitem"],.offer-card,.listing-card,.property-card,[itemtype$="/Apartment"],[itemtype$="/RealEstateListing"],[itemtype$="/Product"]',
    title: 'h1,h2,h3,h4,h5,h6,[itemprop="name"],[data-title],.title,.headline,[role="heading"]',
    link: 'a[itemprop="url"][href],a[data-offer][href],a[data-listing][href],h1 a[href],h2 a[href],h3 a[href]',
    price: '[itemprop="price"],[data-price],.price,.cost,.amount',
    unitPrice: '.unit-price,.price-per-meter,[data-unit-price]',
    address: 'address,[itemprop="address"],[itemprop="streetAddress"],[data-address],.address,.location',
    date: 'time,[itemprop="datePublished"],[itemprop="dateModified"],.published,.date',
    description: '[itemprop="description"],.description,[data-description]',
    attributes: 'dl,table,.params,.features,.attributes,.specs,.details,[data-attributes]',
    skip: 'nav,footer,aside,form,dialog,button,select,input,textarea,template,style,noscript,svg,iframe,canvas,script,[hidden],[inert],[aria-hidden="true"],[contenteditable],[role="navigation"],[role="banner"],[role="dialog"],[role="menu"],[role="contentinfo"],[data-private],[data-contact],[data-ad],[data-recommendation],[aria-label*="похожие" i],[aria-label*="рекоменд" i],[itemprop="seller"],[itemprop="telephone"],[itemprop="email"],[itemprop="author"],[itemprop="contactPoint"],a[href^="tel:" i],a[href^="mailto:" i],del,s,strike',
    next: 'a[rel~="next"][href],link[rel~="next"][href]'
  };
  const privateRoute = /(?:^|[/.;_-])(?:login|logon|logout|signin|sign-in|signup|auth|oauth|sso|register|account|my|profile|user|users|me|owner|seller|billing|passport|agent|phone|cabinet|lk|private|admin|personal|password|favorites|favourites|chat|messages?|contacts?|inbox|mail|crm|dashboard|settings|checkout|payments?|orders?|docs|files|api|redirect|tracking|captcha|кабинет|профиль|сообщения|вход)(?=$|[/.;_?=-])/iu;
  const tracker = /^(?:utm_.*|gclid|yclid|fbclid|ysclid|_ga|_?openstat|msclkid|mc_cid|mc_eid)$/i;
  const sensitive = /(?:access|token|password|passcode|auth|sid|sess|cookie|secret|signat|key|user|login|phone|mail|address|redirect|contact|credential|profile|account|client|jwt|^sso|^code$|^hash$|возврат|почта|пароль|телефон)/iu;
  const localHost = host => host === '127.0.0.1' || host === 'localhost';
  const contact = /[@\s<>"\\]|(?:^|[^\d])(?:\+?\d[().-]*){10,15}(?!\d)/u;
  function blocked(hostname) {
    const host = hostname.toLowerCase().replace(/\.+$/, '');
    // When loaded independently in the offline test harness, fail closed for
    // all live providers until the extension's shared policy is available.
    return globalThis.RusOcenkaPermissions?.blocked(hostname) ??
      !(localHost(host) || host.endsWith('.test'));
  }
  function publicLink(raw, page) {
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 4096 || raw.trim().startsWith('#')) return '';
    try {
      const url = new URL(raw, page);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.origin !== page.origin ||
          blocked(url.hostname) || privateRoute.test(url.hostname)) return '';
      if (url.hostname === 'volgainfo.net' && !globalThis.RusOcenkaPermissions?.volgaURL?.(url.href)) return '';
      const local = localHost(url.hostname);
      if (local ? !(url.protocol === 'http:' && url.port === '5198' && url.pathname.startsWith('/catalog/'))
        : url.port || !url.hostname.includes('.') || /(?:\.local(?:host)?|\.internal|\.lan|\.home|\.onion|\.|\.\d+)$/i.test(url.hostname)) return '';
      const path = decodeURIComponent(url.pathname);
      const fragment = decodeURIComponent(url.hash.slice(1));
      if (privateRoute.test(path) || privateRoute.test(fragment) || contact.test(path) ||
          /(?:^|[/.;_-])(?:token|secret|session(?:id)?|auth|sid|key)(?:$|[/.;_=-])/iu.test(path) ||
          /[%\\\u0000-\u001f]|https?:/iu.test(path)) return '';
      url.hash = '';
      for (const key of [...url.searchParams.keys()]) {
        if (tracker.test(key)) { url.searchParams.delete(key); continue; }
        if (sensitive.test(key) || !/^[a-zA-Z0-9_.-]{1,64}$/.test(key) || url.searchParams.getAll(key).some(value =>
          /[%@\\:/\u0000-\u001f]/u.test(value) || contact.test(value) || privateRoute.test(value) || value.length > 128)) return '';
      }
      return url.href.length <= 2048 ? url.href : '';
    } catch { return ''; }
  }
  function forPage(page) {
    const volga = globalThis.RusOcenkaPermissions?.volgaURL?.(page.href);
    if (volga) return { source: page.hostname, known: true, volga, canPaginate: false,
      selectors: { ...common, ...volgaList } };
    const local = localHost(page.hostname);
    const fixture = local && page.protocol === 'http:' && page.port === '5198' && page.pathname.startsWith('/catalog/');
    const family = local && page.pathname.split('/').find(part => Object.hasOwn(families, part));
    const catalog = local && /^\/catalog\/(?:search\.html|offer\/\d+\.html)$/.test(page.pathname);
    const extra = family ? families[family] : catalog ? families.avito : {};
    const selectors = Object.fromEntries(Object.entries(common).map(([field, rule]) =>
      [field, extra[field] ? extra[field] + ',' + rule : rule]));
    return { source: fixture ? 'fixture' : page.hostname, known: !!family || catalog,
      selectors, canPaginate: fixture && page.pathname === '/catalog/search.html' };
  }
  globalThis.RusOcenkaSources = Object.freeze({ forPage, publicLink, blocked });
})();
