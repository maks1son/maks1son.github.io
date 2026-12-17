// Снимок содержит собственную легенду и отметки. У типового рисунка Word поверх изображения
// находятся выноска, обрезка и ссылка на другую карту. Переиспользуем только его drawing.
export function isMapSnapshot(file) {
  return typeof file?.mapBinding === "string" && /^map-v1:[0-9a-f]{64}$/.test(file.mapBinding) && /^Тольятти-план-\d{4}-\d\d-\d\d-\d{6}\.png$/u.test(file.name);
}

// В верхнем абзаце выноски есть вложенные w:p: простой поиск первого </w:p> испортит документ.
function paragraphRanges(xml) {
  const ranges = [];
  let depth = 0, start = 0;
  for (const match of xml.matchAll(/<\/?w:p(?:\s[^>]*?)?>/g)) {
    const tag = match[0];
    if (tag.endsWith('/>')) continue;
    if (tag[1] !== '/') {
      if (!depth++) start = match.index;
    } else if (--depth === 0) {
      const end = match.index + tag.length;
      ranges.push({start, end, content:xml.slice(start, end)});
    }
  }
  return ranges;
}

function calibratedPicture(paragraph, rid, ratio = 9/16) {
  const drawing = paragraph.match(/<w:drawing>[\s\S]*?<\/w:drawing>/g)?.find(p => p.includes('r:embed="' + rid + '"'));
  if (!drawing) throw new Error('В шаблоне Word не найден рисунок для карты.');
  const picture = drawing.replace(/<a:srcRect\b[^>]*\/>/g, '<a:srcRect/>')
    .replace(/<(wp:extent|a:ext) cx="(\d+)" cy="\d+"/g, (_, tag, width) =>
      '<' + tag + ' cx="' + width + '" cy="' + Math.round(Number(width) * ratio) + '"');
  return '<w:p><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:jc w:val="center"/></w:pPr><w:r>' + picture + '</w:r></w:p>';
}

function caption(text, keepNext) {
  const keep = keepNext ? '<w:keepNext/>' : '';
  return '<w:p><w:pPr>' + keep + '<w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>' +
    text + '</w:t></w:r></w:p>';
}

export function fitMapSnapshots(zip, xml, relsXml, maps, slots, omitSamples = false) {
  if (!omitSamples && !maps.length) return { xml, relsXml };
  const paragraphs = paragraphRanges(xml);
  const patches = [];
  const remove = new Set();
  for (const [index, slot] of slots.entries()) {
    const map = maps[index];
    const generated = map && isMapSnapshot(map);
    const i = paragraphs.findIndex(p => p.content.includes('r:embed="' + slot.rid + '"'));
    const picture = paragraphs[i], title = paragraphs[i + 1], source = paragraphs[i + 2];
    const link = 'rId' + (Number(slot.rid.slice(3)) + 1);
    // Меняем только проверенную тройку «рисунок, подпись, источник» в разделе 8.2.
    if (!picture || !title?.content.includes('Рисунок') || !source?.content.includes('r:id="' + link + '"')) {
      if (map) throw new Error('Проверьте раздел 8.2 в шаблоне Word: место карты изменилось.');
      continue;
    }
    remove.add(link);
    if (!map) {
      // Не показываем чужие демонстрационные планы в незаполненных слотах нового отчёта.
      remove.add(slot.rid);
      zip.remove('word/media/' + slot.base + '.png');
    }
    const content = map && !generated ? calibratedPicture(picture.content,slot.rid,
      map.width > 0 && map.height > 0 ? map.height / map.width : 1) +
      caption('Рисунок 8.'+(3+index)+'. План, предоставленный оценщиком',false) : map ? calibratedPicture(picture.content, slot.rid) +
      caption('Рисунок 8.' + (3 + index) + '. Объект оценки и аналоги на плане Тольятти', true) +
      caption('© OpenStreetMap contributors · www.openstreetmap.org/copyright · ODbL 1.0', false) : '';
    patches.push({ start:picture.start, end:source.end, content });
  }
  for (const {start, end, content} of patches.reverse()) xml = xml.slice(0, start) + content + xml.slice(end);
  relsXml = relsXml.replace(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\/>/g, (tag, id) => remove.has(id) ? '' : tag);
  return { xml, relsXml };
}
