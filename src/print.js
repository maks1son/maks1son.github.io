/**
 * Компактная печатная версия отчёта (A4, «Сохранить как PDF» из диалога печати).
 *
 * Полный официальный документ по-прежнему формируется в Word из мастер-шаблона.
 * Здесь — читаемая экспресс-версия с ключевыми таблицами дела.
 */

import {
  calculateValuation,
  evaluateCaseQuality,
  money,
  moneyPerSqm,
  percent,
  weightFmt,
} from './model.js';
import { numberToWordsRu } from './report.js';
import { outputSigner } from './night/signer-output.js';

const esc = value => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const fmtDate = iso => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return esc(iso);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

const fmtNum = value => (value == null || !Number.isFinite(Number(value)) ? '—' : new Intl.NumberFormat('ru-RU').format(value));

const WALL_LABELS = { панель: 'Панель', кирпич: 'Кирпич', монолит: 'Монолит' };

function correctionsLine(row) {
  const parts = [];
  if (Math.abs(row.tradeAdjustment || 0) > 0.001) parts.push(`торг ${percent(row.tradeAdjustment)}`);
  if (Math.abs(row.finishAdj || 0) > 0.001) parts.push(`отделка ${percent(row.finishAdj)}`);
  if (Math.abs(row.wallAdj || 0) > 0.001) parts.push(`стены ${percent(row.wallAdj)}`);
  if (Math.abs(row.floorAdj || 0) > 0.001) parts.push(`этаж ${percent(row.floorAdj)}`);
  if (Math.abs(row.areaAdj || 0) > 0.001) parts.push(`площадь ${percent(row.areaAdj)}`);
  return parts.length ? parts.join(', ') : 'без корректировок';
}

/**
 * @param {object} caseItem дело из localStorage (objectData + analogs)
 * @param {object} [appraiser] реквизиты оценщика (имя, СРО)
 */
export function renderPrintableReport(caseItem, appraiser, attachments = null) {
  if (!caseItem || !caseItem.objectData) {
    return '<article class="print-doc"><p>Дело не выбрано.</p></article>';
  }

  const o = caseItem.objectData;
  const res = calculateValuation(o, caseItem.analogs || [], o.tradeAdjustment);
  const quality = evaluateCaseQuality(caseItem, res);
  const shares = res.shares || [];
  const reportNo = o.reportNumber || caseItem.number;
  const totalWords = res.total ? numberToWordsRu(res.total) : '';
  const signer = outputSigner(o,appraiser);
  const appraiserName = signer.name;

  const rowsHtml = res.rows.map((r, idx) => `
    <tr>
      <td class="num">${idx + 1}</td>
      <td>
        <div>${esc(r.address)}</div>
        <div class="muted">${esc(r.source || 'Открытый рынок')}${r.url ? ` · ${esc(r.url)}` : ''}</div>
        <div class="muted">${correctionsLine(r)}</div>
      </td>
      <td class="num">${fmtNum(r.area)}</td>
      <td class="num">${fmtNum(r.price)}</td>
      <td class="num">${fmtNum(r.initialPricePerSqm)}</td>
      <td class="num">${weightFmt(r.weight)}</td>
      <td class="num">${fmtNum(r.finalAdjustedPrice)}</td>
    </tr>
  `).join('');

  const sharesHtml = shares.length > 1 ? `
    <section>
      <h2>4. Распределение стоимости по долям</h2>
      <table class="print-table">
        <thead>
          <tr><th>Собственник</th><th>Доля</th><th>Доля, %</th><th>Рыночная стоимость, руб.</th></tr>
        </thead>
        <tbody>
          ${shares.map(s => `
            <tr>
              <td>${esc(s.holder)}</td>
              <td class="num">${esc(s.shareFraction)}</td>
              <td class="num">${esc(s.percentOfTotal)}</td>
              <td class="num">${fmtNum(s.rounded)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </section>
  ` : '';

  return `
    <article class="print-doc">
      <header class="print-head">
        <div>
          <div class="print-brand">РУСОЦЕНКА</div>
          ${signer.company ? `<div class="muted">${esc(signer.company)}</div>` : ''}
        </div>
        <div class="print-meta">
          <div>Отчёт об оценке</div>
          <div class="print-report-no">№ ${esc(reportNo)}</div>
          <div>от ${fmtDate(o.reportDate || caseItem.updatedAt)}</div>
        </div>
      </header>

      <h1>Отчёт об оценке рыночной стоимости</h1>
      <p class="print-subtitle">Жилое помещение (квартира) · сравнительный подход · ФСО № 7</p>

      <section>
        <h2>1. Объект оценки и задание на оценку</h2>
        <table class="print-table print-kv">
          <tbody>
            <tr><th>Адрес объекта</th><td>${esc(o.address)}</td></tr>
            <tr><th>Кадастровый номер</th><td>${esc(o.cadastralNumber || '—')}</td></tr>
            <tr><th>Общая площадь</th><td>${fmtNum(o.area)} м²</td></tr>
            <tr><th>Этаж / этажность</th><td>${esc(o.floor)} / ${esc(o.totalFloors)}</td></tr>
            <tr><th>Количество комнат</th><td>${esc(o.rooms)}</td></tr>
            <tr><th>Материал стен / отделка</th><td>${esc(WALL_LABELS[o.wallMaterial] || o.wallMaterial || '—')} / ${esc(o.finish || '—')}</td></tr>
            <tr><th>Заказчик оценки</th><td>${esc(o.client || '—')}</td></tr>
            <tr><th>Оценщик</th><td>${esc(appraiserName)}</td></tr>
            <tr><th>Дата оценки</th><td>${fmtDate(o.valuationDate)}</td></tr>
            <tr><th>Цель оценки</th><td>${esc(o.purpose || 'Определение рыночной стоимости')}</td></tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>2. Итоговая рыночная стоимость</h2>
        <div class="print-total">
          <div class="print-total-label">Рыночная стоимость полного права собственности</div>
          <div class="print-total-value">${money(res.total)}</div>
          <div class="print-total-words">${res.total ? `${esc(totalWords)} рублей` : 'Расчёт не сформирован'}</div>
        </div>
        <table class="print-table">
          <tbody>
            <tr>
              <th>Удельная цена</th><td class="num">${moneyPerSqm(res.pricePerSqm)}</td>
              <th>Аналогов в расчёте</th><td class="num">${res.selectedCount}</td>
            </tr>
            <tr>
              <th>Коэффициент вариации</th>
              <td class="num">${res.rows.length >= 2 && res.variationCoeff != null ? res.variationCoeff.toFixed(2).replace('.', ',') + '%' : '—'}</td>
              <th>Готовность по ФСО</th><td class="num">${quality.score}% (${quality.passedCount}/${quality.totalChecks})</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>3. Расчёт сравнительного подхода</h2>
        ${res.rows.length ? `
          <table class="print-table print-analogs">
            <thead>
              <tr>
                <th>№</th>
                <th>Аналог, источник и поправки</th>
                <th>Площадь, м²</th>
                <th>Цена предложения, руб.</th>
                <th>Цена 1 м², руб.</th>
                <th>Вес</th>
                <th>Скорр. цена 1 м², руб.</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <p class="print-note">Поправка на торг: ${percent(o.tradeAdjustment)}. Веса рассчитаны по правилу минимального вмешательства (Лейфер). Итог округлён до тысяч рублей.</p>
        ` : `
          <p class="print-note">Выборка аналогов не сформирована. Добавьте не менее трёх аналогов со ссылками на объявления.</p>
        `}
      </section>

      ${sharesHtml}

      <section>
        <h2>${shares.length > 1 ? '5' : '4'}. Заключение</h2>
        <p>
          По состоянию на ${fmtDate(o.valuationDate)} рыночная стоимость объекта оценки по адресу
          ${esc(o.address)} составляет <strong>${money(res.total)}</strong>${res.total ? ` (${esc(totalWords)} рублей)` : ''}.
        </p>
        <div class="print-signatures">
          <div>
            <div class="muted">Оценщик</div>
            <div class="print-sign-line">${esc(appraiserName)}</div>
          </div>
          <div>
            <div class="muted">Подпись / дата</div>
            <div class="print-sign-line">________________ / ${fmtDate(o.reportDate || caseItem.updatedAt)}</div>
          </div>
        </div>
      </section>

      ${attachments?.maps?.length ? attachments.maps.map(map => `
        <section style="break-inside:avoid;break-before:page">
          <h2>Карта расположения объекта и аналогов</h2>
          <img style="display:block;width:100%;max-height:230mm;object-fit:contain" src="${esc(map.url)}" alt="${esc(map.name)}">
        </section>`).join('') : ''}

      ${attachments?.photos?.length ? `
        <section class="print-photos-section">
          <h2>Приложение. Фотографии объекта оценки</h2>
          <div class="print-photo-grid">
            ${attachments.photos.map(photo => `
              <figure class="print-photo">
                <img src="${esc(photo.url)}" alt="${esc(photo.name)}">
                <figcaption>${esc(photo.name)}</figcaption>
              </figure>
            `).join('')}
          </div>
        </section>
      ` : ''}

      ${attachments?.documents?.length ? `
        <section class="print-docs-section">
          <h2>Приложение. Документы объекта оценки</h2>
          <ul class="print-doc-list">
            ${attachments.documents.map(doc => `<li>${esc(doc.name)}${doc.size ? ` — ${Math.round(doc.size / 1024)} КБ` : ''}</li>`).join('')}
          </ul>
        </section>
      ` : ''}

      <footer class="print-footer">
        Экспресс-версия для печати и проверки. Полный официальный отчёт формируется в Word (.docx)
        по утверждённому шаблону ООО «РусОценка». Документ сформирован в системе «РусОценка».
      </footer>
    </article>
  `;
}
