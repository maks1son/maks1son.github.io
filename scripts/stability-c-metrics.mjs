// Produce the same field matrices for development and blind-control reports.
// Inputs are the frozen evaluator's *aggregate* comparisons, not customer data.
import { readFile } from 'node:fs/promises';
import { listingLabels } from '../src/night/import-listing.js';

const percent = value => value == null ? '—' : (100 * value).toFixed(2).replace('.', ',');
const transition = (pair, field, convert = String) => [pair.baseline, pair.candidate]
  .map(row => convert(row[field])).join(' → ');
const timings = row => [row.p50, row.p95, Math.max(...row.samples)]
  .map(value => value == null ? '—' : Math.round(value)).join(' / ');
for (const [index, path] of process.argv.slice(2).entries()) {
  const data = JSON.parse(await readFile(path, 'utf8'));
  const name = index === 0 ? 'Прежняя выборка' : 'Независимая выборка';
  console.log('### ' + name);
  console.log('\nSHA-256 манифеста: ' + data.manifest + '.');
  console.log('Код: ' + data.source.baseline.slice(0, 12) + ' → ' + data.source.candidate.slice(0, 12) + '.');
  for (const medium of ['text', 'image']) {
    console.log('\n**' + (medium === 'text' ? 'Текст' : 'Снимки') + ', n = ' + data.samples[medium] + '**\n');
    console.log('| Поле | Есть | Верно | Пропуск | Ошибка | Лишнее | P, % | R, % |');
    console.log('|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const [field, pair] of Object.entries({ ...data.fields[medium], total: data.totals[medium] })) {
      const row = [listingLabels[field] || '**Все поля**', pair.baseline.present,
        ...['correct', 'missing', 'wrong', 'falseAbsent'].map(key => transition(pair, key)),
        transition(pair, 'precision', percent), transition(pair, 'recall', percent)];
      console.log('| ' + row.join(' | ') + ' |');
    }
  }
  console.log('\nФормула цены за метр: ' + transition(data.calculation, 'correct') +
    ' верных из ' + data.calculation.baseline.present + '; ложных при отсутствии исходных полей: ' +
    transition(data.calculation, 'falseAbsent') + '.');
  console.log('OCR, медиана / p95 / максимум, мс: ' + transition(data.elapsed, 'ocr', timings) + '.');
  console.log('Регрессии по отдельным ячейкам: ' +
    (Object.entries(data.regressed).map(([field, count]) => field + ': ' + count).join('; ') || 'нет') + '.\n');
}
