// Public data notice and the original licence texts of the bundled UI assets.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const dir = new URL('public/map/togliatti/', root);
const meta = JSON.parse(readFileSync(new URL('manifest.json', dir), 'utf8'));
if (!/^togliatti-[a-f0-9]{12}\.bin$/.test(meta.file) || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) {
  throw new Error('Проверьте имя и дату в manifest.json');
}
const data = readFileSync(new URL(meta.file, dir));
if (data.length !== meta.bytes || createHash('sha256').update(data).digest('hex') !== meta.sha256) {
  throw new Error('Контрольная сумма базы не совпала');
}
const packages = JSON.parse(readFileSync(new URL('package.json', root), 'utf8')).dependencies;
const selected = Object.keys(packages).filter(p => p === 'lucide' || p.startsWith('@fontsource-variable/'));
const notices = selected.sort().map(name => {
  const license = readFileSync(new URL('node_modules/'+name+'/LICENSE', root), 'utf8').trim();
  return name + '\n' + '='.repeat(name.length) + '\n\n' + license;
});
writeFileSync(new URL('licenses.txt', dir), notices.join('\n\n\n') + '\n');

const page = `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <meta name="color-scheme" content="light dark">
  <title>Данные карты Тольятти · РусОценка</title>
  <style>
    :root{font:100%/1.55 system-ui,sans-serif;color:#202524;background:#fafbf9;--accent:#11634e;--muted:#58615f}
    @media(prefers-color-scheme:dark){:root{color:#ebf1ef;background:#171c1b;--accent:#91e6c6;--muted:#b0bcb8}}
    main{max-width:42rem;margin:auto;padding:clamp(1rem,5vw,4rem) 1rem}
    h1{font-size:clamp(1.7rem,5vw,2.4rem);line-height:1.15;letter-spacing:-.03em}
    h2{font-size:1.2rem;margin:2em 0 0}
    p{margin:.65em 0 1.15em}
    a{color:var(--accent);text-underline-offset:.2em}
    a:focus-visible,summary:focus-visible{outline:2px solid currentColor;outline-offset:4px}
    .action{display:inline-block;background:var(--accent);color:#fff;padding:.7rem 1rem;border-radius:.7rem;
      font-weight:600;text-decoration:none}
    @media(prefers-color-scheme:dark){.action{color:#142d26}}
    .action:hover{text-decoration:underline}
    small,code{overflow-wrap:anywhere;color:var(--muted)}
    summary{cursor:pointer;color:var(--accent);font-weight:550}
  </style>
</head>
<body>
<main>
  <small>РусОценка · Источники карты</small>
  <h1>Городской округ Тольятти</h1>
  <p>Карта трёх районов по данным на ${meta.date.split('-').reverse().join('.')}.
  Это открытый географический срез, а не кадастровый план. В нём нет дел, цен и результатов оценки.</p>
  <p><a class="action" download href="./${meta.file}">Скачать геоданные · ${(meta.bytes/1e6).toFixed(2).replace('.',',')} МБ</a></p>
  <p><a href="./manifest.json">Метаданные и контрольная сумма</a></p>
  <h2>Условия использования</h2>
  <p><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>.
  Данные и производная база предоставляются по лицензии
  <a href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</a>.
  При распространении сохраняйте атрибуцию и условия лицензии. Для печатной карты укажите
  «© OpenStreetMap contributors · www.openstreetmap.org/copyright · ODbL 1.0».</p>
  <p>Источник: <a href="https://www.osmlab.ru/">OSM Lab</a>.
  Дома, адреса и учреждения отобраны по границе округа. За ней продолжается только
  картографический фон. Для водохранилища к срезу RU-SAM добавлена смежная геометрия
  r2101875 из RU-ULY той же даты. Адресная точка не всегда совпадает с контуром здания
  и не обозначает подъезд.</p>
  <h2>Что означает высота</h2>
  <p>Высота может быть указана в OpenStreetMap, оценена по этажности или показана
  условно. Это не результат обмера. Условные метры не сохранены в базе. Секции
  заменяют объём родительского здания, а не добавляются поверх него.</p>
  <details>
    <summary>Как прочитать файл</summary>
    <p>Файл .bin — JSON в UTF-8, сжатый gzip. После распаковки доступны meta и массивы
    buildings, roads, land, districts, pois и addresses. Объект записан как
    <code>[id, тип, название, код геометрии, координаты, свойства]</code>.
    Идентификаторы n, w, r соответствуют узлам, линиям и отношениям OpenStreetMap;
    числовой суффикс после точки означает часть разрезанной линии, <code>.rest</code>
    — остаток контура за вычетом секций.</p>
    <p>Коды: 0 — точка, 1 — линия, 2 — полигон (внешнее кольцо и отверстия),
    3 — массив полигонов. Точка — пара целых чисел [x,y]. В линии и каждом кольце пары
    записаны подряд в плоском массиве: первая абсолютна, остальные — приращения от предыдущей.
    Для каждой накопленной пары прибавьте соответствующие значения meta.origin и разделите обе
    суммы на meta.scale. Порядок WGS84: долгота, широта.</p>
    <p>Массивы <code>bgLand</code> и <code>bgRoads</code> содержат только безымянные
    полигоны и линии фоновой подложки за границей муниципалитета. Поиск, выбор
    здания, отчёт об окружении и аналитика используют только данные округа. В
    <code>land</code> входят также поверхности grass, scrub, parking, pitch, playground.
    Теги <code>material</code>, <code>roofShape</code> и <code>roofMaterial</code>
    передаются лишь при наличии распознанного исходного значения в OSM.</p>
    <p>Необязательное свойство <code>parts</code> здания — массив записей того же формата:
    реальные <code>building:part</code> с идентификатором родителя <code>parentId</code>,
    а также остаток исходной площади с <code>remainder: true</code>, если секции покрывают её
    не полностью. Плоский план использует сам контур с отверстиями, без второго слоя секций.</p>
    <p><code>height</code> и <code>minHeight</code> — метры из тегов; <code>levels</code>
    и <code>minLevel</code> — этажность и смещение. Нестандартные теги помечены суффиксом
    <code>Tag</code>. <code>repaired</code> отмечает исправленное самопересечение,
    <code>outerIds</code> и <code>coincidentIds</code> — устранённое дублирование,
    <code>kindConflict</code> — несовпадение типов. Счётчики отбора — в
    <code>meta.buildingAudit</code>.</p>
    <small>SHA-256: <code>${meta.sha256}</code></small>
  </details>
  <p><a href="./licenses.txt">Лицензии шрифтов и иконок интерфейса</a></p>
</main>
</body>
</html>
`;
writeFileSync(new URL('index.html', dir), page);
