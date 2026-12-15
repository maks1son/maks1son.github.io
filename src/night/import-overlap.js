// Compare only geometry-adjacent OCR tile boundaries. Never reconcile
// conflicting digits. The underlying image and field proofs remain available.
const norm = line => line.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\d]/gu, '');
const digits = line => line.match(/\d+(?:[.,]\d+)?/gu)?.map(token => token.replace(',', '.')).join('/') || '';
function relation(before, after) {
  const a = norm(before), b = norm(after);
  if (!a || !b) return 0;
  if (a === b && digits(before) === digits(after)) return 2;
  if (digits(before) !== digits(after)) return 0;
  // A tile seam can remove an edge of a line. Only allow a narrow one-sided
  // cut and require a second, exact line in the overlap.
  if (Math.min(a.length, b.length) >= 10 && Math.abs(a.length - b.length) <= 8 &&
      (a.startsWith(b) || a.endsWith(b) || b.startsWith(a) || b.endsWith(a))) return 1;
  return 0;
}
export function mergeTextBlocks(chunks) {
  const lines = [];
  for (const chunk of chunks) {
    const part = chunk.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    let common = Math.min(24, lines.length, part.length);
    for (; common > 0; common--) {
      const window = lines.slice(lines.length - common);
      const scores = part.slice(0, common).map((line, i) => relation(window[i], line));
      const anchored = scores.some(score => score === 2);
      if (!scores.every(Boolean) || !anchored || common === 1 && norm(window[0]).length < 12) continue;
      for (let i = 0; i < common; i++) {
        const index = lines.length - common + i;
        if (scores[i] === 1 && norm(part[i]).length > norm(lines[index]).length) lines[index] = part[i];
      }
      break;
    }
    lines.push(...part.slice(common));
  }
  return lines.join('\n');
}
