import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { F5 as extractHtml, yc as extractDocument, cleanOcrText, enhanceOcrImage } from './documents.js';
import { cleanUrl } from './import-deal.js';
import { identifySource, splitOffers, isRecommendation, beforeRecommendations, recoverWidePrice } from './import-listing.js';
import { checksum } from './import-dialog.js';
import { mergeTextBlocks } from './import-overlap.js';
export { mergeTextBlocks };

export function kindOf(file) {
  const name = file.name?.toLowerCase() || '';
  if (/\.(xlsx|csv|tsv)$/.test(name) || /spreadsheetml|text\/csv|tab-separated/.test(file.type)) return 'table';
  if (/\.(png|jpe?g|bmp|webp)$/.test(name) || /^image\/(?:png|jpeg|webp|bmp)$/i.test(file.type)) return 'image';
  if (/\.html?$/.test(name) || file.type === 'text/html') return 'html';
  if (/\.txt$/.test(name) || file.type === 'text/plain') return 'text';
  if (/\.pdf$/.test(name) || file.type === 'application/pdf') return 'pdf';
  if (/\.docx$/.test(name)) return 'docx';
  return 'unsupported';
}

function decode(text) {
  return String(text).replace(/&(?:nbsp|#160);/gi, ' ').replace(/&(?:quot|#34);/gi, '"')
    .replace(/&amp;/gi, '&').replace(/&(?:lt|gt);/gi, match => match.toLowerCase() === '&lt;' ? '<' : '>')
    .replace(/&#(x[\da-f]+|\d+);/gi, (_, code) => {
      const n = parseInt(code.replace(/^x/i, ''), /^x/i.test(code) ? 16 : 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    });
}

// Never parse untrusted HTML into a document or assign it to innerHTML. Metadata
// and image references remain strings. No CSS, scripts or embedded requests run.
export function readHtml(source, fallbackUrl = '') {
  if (source.length > 4 * 1024 * 1024) throw new Error('Сохраните только страницу объявления, до 4 МБ.');
  let html = source.replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(?:s|del|strike|style|noscript|template|iframe|svg)\b[^>]*>[\s\S]*?<\/(?:s|del|strike|style|noscript|template|iframe|svg)\s*>/gi, ' ')
    .replace(/<([a-z0-9]+)\b[^>]*(?:line-through|old-price|price-old|oldPrice|previous-price)[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');
  for (const match of html.matchAll(/>([^<>]{1,160})(?=<)/gu)) {
    if (isRecommendation(decode(match[1]))) { html = html.slice(0, match.index + 1); break; }
  }
  // The legacy extractor folds all JSON-LD objects together and rounds the
  // first price. Feed it only the visible page and process one matching node.
  const tags = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ');
  const result = extractHtml(tags);
  const meta = {};
  const images = new Set();
  const addImage = value => {
    const url = cleanUrl(typeof value === 'string' ? value : value?.url);
    if (url && images.size < 20) images.add(url);
  };
  if (result.url || fallbackUrl) meta.url = cleanUrl(result.url || fallbackUrl);
  let tagPrice = '', tagCurrency = '';
  for (const [tag] of tags.matchAll(/<(?:meta|link|img)\b[^>]{1,4096}>/gi)) {
    const attributes = Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/gi)]
      .map(([, key, , value]) => [key.toLowerCase(), decode(value)]));
    const key = attributes.property || attributes.name || attributes.itemprop || attributes.rel;
    const value = attributes.content || attributes.href;
    if (['url', 'canonical', 'og:url'].includes(key) && value && !meta.url) meta.url = cleanUrl(value);
    if (['og:image', 'image', 'twitter:image'].includes(key)) addImage(value || attributes.src);
    if (['product:price:amount', 'price'].includes(key) && value && !tagPrice) tagPrice = value;
    if (['product:price:currency', 'priceCurrency'].includes(key) && value && !tagCurrency) tagCurrency = value;
    if (key === 'datePublished' && value) meta.publishedAt = value.slice(0, 10);
    if (key === 'dateModified' && value) meta.updatedDate = value.slice(0, 10);
  }
  const nodes = [];
  for (const [, json] of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let list;
    try { list = [JSON.parse(json)].flat(); } catch { continue; }
    for (const node of list.flatMap(value => value?.['@graph'] || [value])) {
      if (!node || typeof node !== 'object') continue;
      if (node.offers || node.address || node.price != null || node.floorSize ||
          /^(?:Apartment|Residence|House|RealEstateListing|Product|Offer)$/i.test(node['@type'])) nodes.push(node);
    }
  }
  const link = node => cleanUrl(node.url || node.offers?.url || node['@id']);
  const comparable = url => url.replace(/\/$/u, '');
  const matching = meta.url ? nodes.filter(item => comparable(link(item)) === comparable(meta.url)) : [];
  const node = matching.length === 1 ? matching[0] :
    nodes.length === 1 && (!meta.url || !link(nodes[0])) ? nodes[0] : null;
  const rubles = code => !code || /^(?:RUB|RUR|руб\.?|₽)$/iu.test(String(code).trim());
  const fragments = [];
  if (tagPrice && rubles(tagCurrency)) meta.price = tagPrice;
  if (node) {
    if (!meta.url && link(node)) meta.url = link(node);
    const price = node.offers?.price ?? node.price;
    const currency = node.offers?.priceCurrency || node.priceCurrency || tagCurrency;
    if (price != null && rubles(currency)) meta.price = price;
    else if (!rubles(currency)) delete meta.price;
    const address = node.address || node.offers?.availableAtOrFrom?.address;
    if (typeof address === 'string') meta.address = address;
    else if (address?.streetAddress) meta.address = [address.addressRegion, address.addressLocality, address.streetAddress]
      .filter(Boolean).join(', ');
    for (const image of [node.image].flat()) addImage(image);
    if (node.geo?.latitude != null && node.geo?.longitude != null) {
      meta.latitude = node.geo.latitude; meta.longitude = node.geo.longitude;
      meta.coordinateSource = meta.url || 'JSON-LD сохранённой страницы';
    }
    if (typeof node.name === 'string') fragments.push(node.name);
    if (typeof node.description === 'string') {
      meta.description = beforeRecommendations(node.description);
      fragments.push(meta.description);
    }
    if (node.floorSize?.value && (!node.floorSize.unitCode || node.floorSize.unitCode === 'MTK')) meta.area = node.floorSize.value;
    if (node.numberOfRooms) meta.rooms = node.numberOfRooms;
    if (node.yearBuilt) meta.yearBuilt = node.yearBuilt;
    if (typeof node.datePublished === 'string') meta.publishedAt = node.datePublished.slice(0, 10);
    if (typeof node.dateModified === 'string') meta.updatedDate = node.dateModified.slice(0, 10);
  }
  const text = beforeRecommendations(decode([...fragments, result.text].join('\n')))
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n/g, '\n').trim();
  if (!text && !meta.price && !meta.address) throw new Error('В HTML нет доступного текста объявления.');
  return { text, meta, images: [...images] };
}

export function canRequest(url) {
  if (!url || !cleanUrl(url)) return false;
  const info = identifySource(url);
  const target = new URL(info.url);
  return info.adapter !== 'other' && !!info.externalId && target.protocol === 'https:' && !target.port &&
    !/(?:\/|^)(?:login|auth|profile|account|private|api|admin|user|chat|contact|logout)(?:\/|$)/i.test(target.pathname);
}
export async function readPublicOffer(input, signal) {
  const url = cleanUrl(input);
  if (!canRequest(url)) throw new Error('Вставьте текст или снимок. Загрузка доступна только для открытых объявлений известных площадок.');
  const response = await fetch(url, { signal, mode: 'cors', credentials: 'omit', redirect: 'error',
    cache: 'no-store', referrerPolicy: 'no-referrer' });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html') || !response.body)
    throw new Error('Не удалось получить открытую страницу.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0, text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4 * 1024 * 1024) throw new Error('Страница больше 4 МБ.');
      text += decoder.decode(value, { stream: true });
    }
  } finally { await reader.cancel().catch(() => {}); }
  const result = readHtml(text + decoder.decode(), url);
  if (/капч[ау]|captcha|введите код с картинки|доступ ограничен|войдите в аккаунт/i.test(result.text))
    throw new Error('Страница требует авторизации или проверки.');
  return result;
}

// Uniform, dark navigation bars often disappear under a page-wide threshold:
// OCR sees a rectangle, not the white title. Normalize *only* a full-width,
// flat band with bright ink and no material darker than the background.
// Do this after the existing contrast pass so body pixels remain unchanged.
function normalizeLightHeading(canvas) {
  const { width, height } = canvas;
  if (width < 160 || height < 80) return;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const limit = Math.min(320, Math.floor(height / 2));
  if (context.getImageData(3, 3, 1, 1).data[0] > 170) return;
  const pixels = context.getImageData(0, 0, width, limit);
  const data = pixels.data;
  const background = data[4 * (width * 3 + 3)];
  let bottom = 0;
  while (bottom < limit) {
    const start = bottom * width;
    if (Math.abs(data[4 * (start + 3)] - background) > 10 ||
        Math.abs(data[4 * (start + width - 4)] - background) > 10) break;
    bottom++;
  }
  if (bottom < 24 || bottom === limit) return;
  const count = width * bottom;
  let lighter = 0, darker = 0, flat = 0;
  for (let offset = 0; offset < count * 4; offset += 4) {
    const difference = data[offset] - background;
    if (Math.abs(difference) <= 10) flat++;
    if (difference < -20) darker++;
    if (difference > 60) lighter++;
  }
  if (flat < count * 0.7 || darker > count * 0.002 || lighter < count * 0.003) return;
  const slope = 255 / (255 - background);
  for (let offset = 0; offset < count * 4; offset += 4) {
    const ink = (255 - data[offset]) * slope;
    data[offset] = data[offset + 1] = data[offset + 2] = ink;
  }
  context.putImageData(pixels, 0, 0, 0, 0, width, bottom);
}

// Some property cards use white digits on a solid coloured price badge.
// Require a wide, flat band with contrasting ink, not a photograph.
function lightenBadges(canvas) {
  const {width:w,height:h}=canvas;
  if (h<w) return;
  const ctx=canvas.getContext("2d"), image=ctx.getImageData(0,0,w,h), p=image.data;
  const bands=[], badges=[];
  for(let y=0;y<h;y++){
    let first=w,last=-1,count=0;
    for(let x=0;x<w;x++){
      const i=4*(y*w+x);
      if (p[i+2]-p[i]>140 && p[i+1]-p[i]>65) { first=Math.min(first,x); last=x; count++; }
    }
    const prev=bands.at(-1);
    if(count<w*.16) continue;
    if(prev && prev.bottom===y-1 && Math.abs(first-prev.left)<w*.04 && Math.abs(last-prev.right)<w*.04)
      prev.bottom=y;
    else bands.push({left:first,right:last,top:y,bottom:y});
  }
  for(const {left,right,top,bottom} of bands) {
    if(bottom-top<18 || bottom-top>w*.22 || right-left<3*(bottom-top)) continue;
    let ink=0;
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) if(p[4*(y*w+x)]>200) ink++;
    if(ink<(bottom-top)*(right-left)*.025 || ink>(bottom-top)*(right-left)*.35) continue;
    badges.push({left,top,width:right-left+1,height:bottom-top+1});
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++){
      const i=4*(y*w+x);
      p[i]=p[i+1]=p[i+2]=255-p[i];
    }
  }
  ctx.putImageData(image,0,0);
  return badges.length===1 ? badges[0] : null;
}

async function recognize(draw, count, { signal, progress, onLayoutRetry }, wholeImage = false) {
  const { russianWorker } = await import('./local-ocr.js');
  const chunks = [];
  let tile = 0, wide = false, retry = false;
  signal.throwIfAborted();
  const worker = await russianWorker(event => {
    if (event.status === 'recognizing text' && !signal.aborted)
      progress('Распознавание · фрагмент ' + (tile + 1) + ' из ' + count,
        wide ? (Number(retry) + event.progress) / 2 : (tile + event.progress) / count);
  }, signal);
  try {
    for (; tile < count; tile++) {
      signal.throwIfAborted();
      const canvas = await draw(tile);
      let stop;
      try {
        const badge=wholeImage && lightenBadges(canvas);
        await enhanceOcrImage(canvas, signal);
        if (!tile) normalizeLightHeading(canvas);
        signal.throwIfAborted();
        const abort = new Promise((_, reject) => {
          stop = () => reject(signal.reason);
          signal.addEventListener('abort', stop, { once: true });
        });
        const read = async mode => {
          const result = await Promise.race([worker.recognize(canvas, mode, {blocks:!!badge || (wholeImage && canvas.height>canvas.width)}), abort]);
          // Keep physical line boundaries, including dates and decimals.
          let raw=result.data?.text || '';
          const lines=result.data.blocks?.flatMap(b=>b.paragraphs.flatMap(p=>p.lines)) || [];
          try {
            // Re-read isolated non-numeric glyphs only in explicitly numeric rows.
            const invalidMeasure=/^((?:Площадь (?:кухни|общая|жилая)|Комнат|Кухня):)\s+[$§ЗОІISВ]\s*$/i;
            for (const row of lines.filter(l=>invalidMeasure.test(l.text)).slice(0,4)) {
              const word=row.words.at(-1);
              if (!word || word.text.trim().length!==1) continue;
              const {x0,y0,x1,y1}=word.bbox;
              const chip=document.createElement("canvas");
              chip.width=(x1-x0)*2+32;
              chip.height=(y1-y0)*2+32;
              const ctx=chip.getContext("2d");
              ctx.fillStyle="white";
              ctx.fillRect(0,0,chip.width,chip.height);
              ctx.drawImage(canvas,x0,y0,x1-x0,y1-y0,16,16,chip.width-32,chip.height-32);
              const digits=await russianWorker(()=>{},signal,"eng");
              try {
                await digits.setParameters({tessedit_pageseg_mode:"10",tessedit_char_whitelist:"0123456789"});
                const {data}=await Promise.race([digits.recognize(chip),abort]);
                const value=data.text.trim();
                if (/^[1-9]$/.test(value) && data.confidence>=70)
                  raw=raw.replace(row.text.trim(),row.text.match(invalidMeasure)[1]+" "+value);
              } finally { await digits.terminate(); }
            }
            if (/^Этаж:\s*\d{3,5}\s*$/im.test(raw)) {
              const row=lines.find(l=>/^Этаж:\s*\d{3,5}\s*$/i.test(l.text));
              if (row && row.words.length===2) {
                const {x0,y0,x1,y1}=row.words[1].bbox;
                const digits=await russianWorker(()=>{},signal,"eng");
                try {
                  await digits.setParameters({tessedit_pageseg_mode:"7",tessedit_char_whitelist:"0123456789/"});
                  const cropped=await digits.recognize(canvas,{rectangle:{left:Math.max(0,x0-4),top:Math.max(0,y0-5),width:Math.min(canvas.width-x0+4,x1-x0+8),height:Math.min(canvas.height-y0+5,y1-y0+10)}});
                  const pair=cropped.data.text.trim();
                  if (/^\d{1,2}\/\d{1,2}$/.test(pair)) raw=raw.replace(row.text.trim(),"Этаж: "+pair);
                } finally { await digits.terminate(); }
              }
            }
            if (badge && lines.filter(l=>/^цена[ :|]/i.test(l.text)).length===1 &&
                lines.some(l=>/^цена[ :|]/i.test(l.text) && l.bbox.y0<badge.top+badge.height && l.bbox.y1>badge.top) &&
                /^цена[ :|]+[\d &|рp₽.\x60]+$/im.test(raw)) {
              const chip=document.createElement("canvas");
              chip.width=badge.width+36;
              chip.height=badge.height+36;
              const ctx=chip.getContext("2d");
              ctx.fillStyle="white";
              ctx.fillRect(0,0,chip.width,chip.height);
              ctx.drawImage(canvas,badge.left,badge.top,badge.width,badge.height,18,18,badge.width,badge.height);
              const latin=await russianWorker(()=>{},signal,"eng");
              let price;
              try { price=await Promise.race([latin.recognize(chip,{tessedit_pageseg_mode:"7"}),abort]); } finally { await latin.terminate(); }
              const value=price.data.text.trim();
              if (/^\d[\d ]{5,13} *[р₽pP]\.?$/i.test(value))
                raw=raw.replace(/^цена[ :|]+[\d &|рp₽.\x60]+$/im,"Цена: "+value.replace(/[pP]/,"р"));
            }
          } catch (error) {
            if (signal.aborted) throw error;
            // Keep the first pass if the optional digit model is unavailable.
          }
          return raw.replace(/^(Микрорайон: *)б(?=[А-Я] *$)/gm,"$16").split(/\r?\n/).map(line => cleanOcrText(line)).filter(Boolean).join('\n');
        };
        wide = wholeImage && count === 1 && canvas.width > canvas.height;
        const text = await read();
        if (!wide) chunks.push(text);
        else {
          const selected = await recoverWidePrice(text, async () => {
            retry = true;
            try { return await read({ tessedit_pageseg_mode: '4' }); }
            catch (error) {
              signal.throwIfAborted();
              if (error?.name === 'AbortError') throw error;
              return text; // Optional reread cannot discard an otherwise usable first pass.
            }
          });
          signal.throwIfAborted();
          if (selected !== text) onLayoutRetry?.();
          chunks.push(selected);
          progress('Распознавание · фрагмент 1 из 1', 1);
        }
      } finally {
        if (stop) signal.removeEventListener('abort', stop);
        canvas.width = canvas.height = 0;
      }
    }
  } finally { await worker.terminate(); }
  return mergeTextBlocks(chunks);
}

export async function readImage(blob, options) {
  const { rotation = 0, region = [0, 0, 100, 100], signal } = options;
  signal.throwIfAborted();
  const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
  try {
    if (!bitmap.width || !bitmap.height || bitmap.width * bitmap.height > 64e6) throw new Error('Выберите снимок до 64 Мп.');
    if (![0, 90, 180, 270].includes(rotation)) throw new Error('Неверный угол поворота.');
    const [left, top, width, height] = region;
    if (region.length !== 4 || !region.every(Number.isFinite) || Math.min(left, top) < 0 ||
      Math.min(width, height) <= 0 || left + width > 100 || top + height > 100)
      throw new Error('Выберите область в пределах изображения.');
    if (!rotation && !left && !top && width===100 && height===100 && bitmap.width>bitmap.height) {
      const { desktopOffer }=await import('./listing-screenshot.js');
      const offer=await desktopOffer(bitmap,signal,step=>options.progress?.(step.stage,step.pct/100));
      if (offer) { options.onLayoutRetry?.(); return offer.text; }
    }
    const sx = left * bitmap.width / 100, sy = top * bitmap.height / 100;
    const sw = width * bitmap.width / 100, sh = height * bitmap.height / 100;
    const rotated = rotation % 180 !== 0;
    const w = rotated ? sh : sw, h = rotated ? sw : sh;
    const scale = Math.min(2, 1700 / w, Math.max(1, 1200 / w));
    const total = Math.round(h * scale);
    if (total > 150000 || w * scale < 32 || total < 20) throw new Error('Выберите более крупную область изображения.');
    const step = total <= 3000 ? 3000 : 1900, overlap = 220;
    const count = Math.max(1, Math.ceil((total - overlap) / step));
    return await recognize(tile => {
      const canvas = document.createElement('canvas');
      const offset = tile * step;
      canvas.width = Math.round(w * scale); canvas.height = Math.min(total - offset, step + overlap);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.translate(canvas.width / 2, total / 2 - offset);
      context.rotate(rotation * Math.PI / 180);
      context.scale(scale, scale);
      context.drawImage(bitmap, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
      return canvas;
    }, count, options, left === 0 && top === 0 && width === 100 && height === 100);
  } finally { bitmap.close(); }
}

async function readPdf(blob, options) {
  const { signal, progress } = options;
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc ||= new URL(pdfWorkerUrl, import.meta.url).href;
  const loading = pdfjs.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false, useSystemFonts: true });
  const stop = () => { loading.destroy().catch(() => {}); };
  signal.addEventListener('abort', stop, { once: true });
  try {
    const pdf = await loading.promise;
    if (pdf.numPages > 60) throw new Error('Разделите PDF на файлы до 60 страниц.');
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      signal.throwIfAborted();
      progress('Страница ' + i + ' из ' + pdf.numPages, (i - 1) / pdf.numPages);
      const page = await pdf.getPage(i);
      try {
        const { items } = await page.getTextContent();
        let text = '', lastY;
        for (const item of items) {
          if (!item.str) continue;
          const y = item.transform?.[5];
          if (lastY != null && Math.abs(lastY - y) > 4) text += '\n';
          text += item.str + (item.hasEOL ? '\n' : ' ');
          lastY = item.hasEOL ? null : y;
        }
        let method = 'pdf';
        if (text.replace(/[^\p{L}\d]/gu, '').length < 8) {
          method = 'ocr';
          text = await recognize(async () => {
            const size = page.getViewport({ scale: 1 });
            const factor = Math.min(2.2, 4200 / Math.max(size.width, size.height), Math.sqrt(9e6 / (size.width * size.height)));
            const viewport = page.getViewport({ scale: factor });
            const canvas = document.createElement('canvas');
            canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
            await page.render({ canvasContext: canvas.getContext('2d', { willReadFrequently: true }), viewport }).promise;
            return canvas;
          }, 1, { signal, progress: (stage, fraction) => progress('Стр. ' + i + ': ' + stage, (i - 1 + fraction) / pdf.numPages) });
        }
        pages.push({ text: text.trim().replace(/\n\s*\n/g, '\n'), method, pageNumber: i });
      } finally { page.cleanup(); }
    }
    return pages;
  } finally {
    signal.removeEventListener('abort', stop);
    await loading.destroy().catch(() => {});
  }
}

export async function extractMaterial(material, options) {
  const { kind, blob, name } = material;
  const { signal, progress } = options;
  signal.throwIfAborted();
  progress('Чтение материала', 0);
  if (kind === 'unsupported') throw new Error('Формат не поддерживается. Прикрепите другой файл или вставьте текст.');
  if (blob?.size > 32 * 1024 * 1024) throw new Error('Размер файла превышает 32 МБ.');
  let entries;
  if (kind === 'image') {
    let reviewPrice = false;
    const text = await readImage(blob, { ...options, onLayoutRetry: () => { reviewPrice = true; } });
    const hash = await checksum(await blob.arrayBuffer());
    entries = [{ text, method: 'ocr', reviewPrice, imageHashes: [hash], region: options.region, rotation: options.rotation }];
  } else if (kind === 'pdf') entries = await readPdf(blob, options);
  else if (kind === 'table') {
    const { openTable, tableRows } = await import('./import-table.js');
    const config = options.table;
    const table = await openTable(material, config);
    const source = await table.read(config.sheet);
    entries = tableRows(source, config.header, config.mapping).map(row => ({ ...row, method: 'table', text: '' }));
  } else if (kind === 'html') {
    entries = [{ ...readHtml(blob ? await blob.text() : material.text), method: 'html' }];
  } else {
    const text = kind === 'docx' ? (await extractDocument(blob, name, { signal })).rawText : blob ? await blob.text() : material.text;
    if (text?.length > 2 * 1024 * 1024) throw new Error('Слишком много текста. Разделите материал на части.');
    entries = splitOffers(text).map(part => ({ text: part, method: kind }));
  }
  signal.throwIfAborted();
  if (!entries.length || entries.every(entry => !entry.text?.trim() && !entry.meta))
    throw new Error('Не удалось извлечь текст. Повторите распознавание или вставьте данные вручную.');
  return entries;
}
