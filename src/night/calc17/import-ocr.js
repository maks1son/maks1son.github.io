import { preparePage, detectTables, originalRegion, mayBeSideways, quarterTurn, halfTurn } from './import-ocr-layout.js';
import { marginQuad, sampleCell, renderCell, visibleSign, lastSuperscript, withoutFirstStroke, reconcileSign } from './import-ocr-pixels.js';
import { parseCell, coordinate } from './import-values.js';

// Locally selected image only. Never upload a page, interpret it as code or
// change a verified source: even high-confidence rows are unconfirmed drafts.
function abortable(task, signal, timeout = 90000) {
  signal?.throwIfAborted();
  let timer, cancel;
  const guard = new Promise((_, reject) => {
    cancel = () => reject(signal.reason);
    signal?.addEventListener('abort', cancel, { once: true });
    timer = setTimeout(() => reject(new Error('Распознавание заняло слишком много времени. Сузьте область или заполните таблицу вручную.')), timeout);
  });
  return Promise.race([task, guard]).finally(() => {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  });
}

function raster(canvas) {
  if (!canvas?.width || !canvas.height || canvas.width * canvas.height > 24000000) {
    throw new Error('Выберите область таблицы размером до 24 Мп или введите значения вручную.');
  }
  const scale = Math.min(1, 2200 / Math.max(canvas.width, canvas.height));
  const working = document.createElement('canvas');
  working.width = Math.max(1, Math.round(canvas.width * scale));
  working.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = working.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, working.width, working.height);
  ctx.drawImage(canvas, 0, 0, working.width, working.height);
  const pixels = ctx.getImageData(0, 0, working.width, working.height);
  working.width = 0;
  return preparePage(pixels);
}

async function read(worker, sample, signal, cap = 38, psm = '7', whitelist = '') {
  signal?.throwIfAborted();
  const canvas = renderCell(sample, cap);
  try {
    // Encode before dispatch. Otherwise an abort during the worker client's
    // asynchronous canvas.toBlob() can post to an already terminated worker.
    const blob = await abortable(new Promise(resolve => canvas.toBlob(resolve, 'image/png')), signal);
    if (!blob) throw new Error('Не удалось подготовить ячейку. Введите данные вручную.');
    const bytes = await abortable(blob.arrayBuffer(), signal);
    signal?.throwIfAborted();
    const { data } = await abortable(worker.recognize(bytes, {
      tessedit_pageseg_mode: psm, tessedit_char_whitelist: whitelist,
    }, { text: true }), signal);
    signal?.throwIfAborted();
    return { text: (data?.text || '').trim().replace(/\s+/g, ' '), confidence: data?.confidence || 0 };
  } finally {
    canvas.width = 0;
  }
}

const numeric = s => ['number', 'range'].includes(parseCell(s).kind);

async function orientByWriting(worker, layout, signal) {
  const { page, tables } = layout;
  const sideways=mayBeSideways(page,tables);
  if (!sideways) {
    // Most landscape tables are upright. One or two confidently legible header
    // words are sufficient to avoid reprocessing the page. Sparse, numeric-only
    // and ambiguous headings must not silently get a different orientation.
    const table=tables.reduce((a,b)=>a.cells.length>=b.cells.length?a:b)
    const top=table.cells.filter(c=>c.r===0).slice(0,2);
    for(const c of top) {
      const sample=sampleCell(page,c.quad,{mask:table.mask,border:table.ruled});
      if(!sample || visibleSign(sample)==='—')continue;
      const title=await read(worker,sample,signal,36);
      if(/^[\p{L}]{3,}(?:[ -][\p{L}]{2,})*$/u.test(title.text) && title.confidence>=72)return layout;
    }
  }
  // Score the top row and interior numeric cells in each proposed *reading*
  // direction. Inverting digits can still look like digits (100 → 001);
  // reward words in the header, as well as numbers in the body. A long
  // caption alone is ambiguous and is never a vote for either direction.
  const candidates = []
  for (const angle of (sideways ? [0,-90,90] : [0,180])) {
    signal?.throwIfAborted()
    const candidate = angle ? detectTables(angle===180 ? halfTurn(page) : quarterTurn(page,angle),{inferFromMargin:false}) : layout
    if (!candidate.tables.length) continue
    const t = candidate.tables.reduce((a,b)=>a.cells.length>=b.cells.length?a:b)
    const header = t.cells.filter(cell=>cell.r===0).slice(0,4)
    const body = t.cells.filter(cell=>cell.r>0 && cell.c>0)
    const interior = [body[0],body[1],body[Math.floor(body.length/2)],body.at(-1)].filter(Boolean)
    let score = 0, count = 0, headers = 0, numbers = 0
    for (const cell of new Set([...header,...interior])) {
      const crop = sampleCell(candidate.page,cell.quad,{mask:t.mask,border:t.ruled})
      if (!crop || visibleSign(crop)==='—') continue
      const {text,confidence}=await read(worker,crop,signal,36)
      const words=text.match(/[\p{L}]{2,}/gu) || []
      const letters=words.join('').length
      const strength=Math.max(.12,Math.min(1,confidence/100))
      const value=numeric(text)
      if(cell.r===0 && letters>=3 && confidence>=55)headers++;
      if(cell.r>0 && value && confidence>=45)numbers++;
      const leadingZero=/^[+−-]?0\d/.test(text)
      const unexpected=/[|{}<>`\\]/.test(text)
      score+=cell.r===0 ? Math.min(8,letters)*strength + (letters>=3 ? 1 : 0) :
        (value ? (leadingZero ? .25 : 4)+strength*2 : Math.min(3,letters)*strength)
      if(unexpected)score-=1.5
      count++
    }
    candidates.push({candidate,score:count?score/count:0,angle,headers,numbers})
  }
  candidates.sort((a,b)=>b.score-a.score)
  if (candidates.length<2 || candidates[0].score<candidates[1].score+.22) return layout
  if (candidates[0].angle===180 && (candidates[0].headers<2 || !candidates[0].numbers ||
      candidates[0].score<candidates[1].score+.8)) return layout
  return candidates[0].candidate
}

async function readCell(worker, sample, signal, body) {
  if (!sample) return { text: '', confidence: null };
  const sign = visibleSign(sample);
  if (sign === '—') return { text: sign, confidence: null };
  let result = await read(worker, sample, signal);
  if (!result.text || (body && /^[оoОO0(),.+%−–—\s-]+$/u.test(result.text) && !numeric(result.text))) {
    const alt = await read(worker, sample, signal, 31, '8');
    if ((!result.text && alt.text) || (body && numeric(alt.text))) result = { ...alt, check: true };
  }
  if (body && /^[оoОO0]$/u.test(result.text)) {
    const alt = await read(worker, sample, signal, 32, '10', '0123456789');
    if (alt.text === '0' && result.text !== '0') result = { ...alt, check: true };
  }
  if ((sign === '−' || sign === '+') && /^[+—–−-]\s*[+—–−-]\s*\d/u.test(result.text)) {
    // Duplicated signs can come from a serif, motion blur or two real marks.
    // Resolve only with an independent reading after removing ONE ink group.
    const rest = withoutFirstStroke(sample);
    if (rest) {
      const second = await read(worker, rest, signal, 35);
      const fixed = reconcileSign(result.text, sign, second.text);
      if (fixed && numeric(fixed)) result = { ...result, text: fixed, check: true };
    }
  }
  if (/^[—–]\s*\d/u.test(result.text) && numeric(result.text.replace(/^[—–]/u, '−'))) {
    result = { ...result, text: result.text.replace(/^[—–]/u, '−'), check: true };
  }
  if (body && sign && /^\d/.test(result.text) && numeric(result.text)) {
    result = { ...result, text: sign + result.text, check: true };
  }
  return result;
}

async function readTable(worker, page, table, signal, tick) {
  const rows = Array.from({ length: table.rows }, () => Array(table.columns).fill(''));
  const check = [], confidences = [];
  const sample = (quad, margin) => sampleCell(page, quad, { mask: table.mask, border: table.ruled && !margin, margin });
  const marginText = async before => {
    const group = sample(marginQuad({ ...table, maskWidth: page.width }, before), before ? 'before' : 'after');
    if (!group) return '';
    const { text } = await read(worker, group, signal, 33);
    if (/м[?]$/iu.test(text)) {
      const sup = lastSuperscript(group);
      if (sup) {
        const digit = await read(worker, sup, signal, 34, '10', '0123456789');
        if (digit.text === '2' || digit.text === '3') return text.slice(0, -1) + (digit.text === '2' ? '²' : '³');
      }
    }
    return text;
  };
  const name = await marginText(true);
  tick();
  for (const cell of table.cells) {
    signal?.throwIfAborted();
    const { r, c } = cell;
    const result = await readCell(worker, sample(cell.quad), signal, r > 0 && c > 0);
    rows[r][c] = result.text;
    if (result.confidence !== null) {
      confidences.push(result.confidence);
      if (result.confidence < 65 || result.check) check.push(coordinate(r, c));
    }
    tick();
  }
  const footnote = await marginText(false);
  tick();
  const notes = [
    footnote, page.angle ? 'Автоповорот: ' + page.angle + '°.' : '',
    !table.ruled ? 'Столбцы определены по пробелам. Проверьте их границы.' : '',
    check.length ? 'Особенно внимательно сверьте: ' + check.join(', ') + '.' : '',
  ].filter(Boolean).join('\n');
  const confidence = confidences.length ? Math.round(confidences.reduce((s, c) => s + c, 0) / confidences.length) : 0;
  return { name, rows, merges: table.merges, notes, confidence, region: originalRegion(page, table.bounds) };
}

export async function recognizeTables(canvas, { signal, progress = () => {} } = {}) {
  signal?.throwIfAborted();
  progress('Определение строк и столбцов', 0);
  // A lone caption and a lone footnote are on opposite sides. Geometry alone
  // cannot distinguish them; compare actual glyphs before choosing the turn.
  const layout = detectTables(raster(canvas), { inferFromMargin: false });
  signal?.throwIfAborted();
  if (!layout.tables.length) throw new Error('Границы таблицы не найдены. Поверните изображение, выберите область крупнее или заполните вручную.');
  progress('Подготовка локального распознавания', .05);
  const { russianWorker } = await import('../local-ocr.js');
  const worker = await russianWorker(() => {}, signal);
  try {
    if (mayBeSideways(layout.page, layout.tables)) progress('Проверка направления текста', .08);
    const { page, tables } = await orientByWriting(worker, layout, signal);
    let done = 0;
    const total = tables.reduce((n, t) => n + t.cells.length + 2, 0);
    const tick = () => {
      signal?.throwIfAborted();
      done++;
      progress('Чтение фрагментов: ' + done + ' из ' + total, .1 + .89 * done / total);
    };
    const results = [];
    for (const table of tables) results.push(await readTable(worker, page, table, signal, tick));
    signal?.throwIfAborted();
    if (!results.some(t => t.rows.flat().some(Boolean))) {
      throw new Error('Текст не найден. Выберите фрагмент крупнее или внесите данные вручную.');
    }
    for (let i = 1; i < results.length; ++i) {
      const prev = results[i - 1];
      if (results[i].name && prev.notes.split('\n')[0] === results[i].name) prev.notes = prev.notes.split('\n').slice(1).join('\n');
    }
    progress('Сверьте значения и структуру', 1);
    signal?.throwIfAborted();
    return results;
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error && /вручную/iu.test(error.message)) throw error;
    throw new Error('Не удалось прочитать изображение. Выделите область крупнее или заполните таблицу вручную.', { cause: error });
  } finally {
    await worker.terminate();
  }
}
