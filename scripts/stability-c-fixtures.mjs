// No network, customer files, fixtures from the blind sample or production state.
import JSZip from 'jszip';

const file = (name, buffer, mimeType) => ({ name, buffer: Buffer.from(buffer), mimeType });
const lines = n => ['Тольятти, ул. Синтетическая, д. ' + n, 'Общая площадь: 59 м²',
  'Этаж: 3 из 14', 'Цена: 4 100 000 руб.'];

export async function syntheticFiles(context) {
  const page = await context.newPage();
  const members = {};
  try {
    await page.setViewportSize({ width: 940, height: 480 });
    const sample = n => '<style>body{margin:0;font:32px/1.65 "DejaVu Sans";background:white}' +
      'header{padding:18px 34px;background:#315fa7;color:white}article{padding:24px 34px}</style>' +
      '<header>Циан · учебная карточка</header><article>' + lines(n).join('<br>') + '</article>';
    await page.setContent(sample(611));
    const png = await page.screenshot();
    members.png = file('offer.png', png, 'image/png');
    await page.setContent(sample(612));
    members.jpeg = file('sample.jpeg', await page.screenshot({ type: 'jpeg', quality: 90 }), 'image/jpeg');
    await page.setContent(sample(613));
    members.pdf = file('native.pdf', await page.pdf({ width: '940px', height: '480px' }), 'application/pdf');
    await page.setContent(sample(614));
    const raster = await page.screenshot();
    await page.setContent('<style>body{margin:0}</style><img style="display:block;width:940px" src="data:image/png;base64,' +
      raster.toString('base64') + '">');
    members.scan = file('scan.pdf', await page.pdf({ width: '940px', height: '480px', printBackground: true }), 'application/pdf');
    const doc = new JSZip();
    doc.file('word/document.xml', '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      lines(615).map(line => '<w:p><w:r><w:t>' + line + '</w:t></w:r></w:p>').join('') + '</w:body></w:document>');
    members.docx = file('offer.docx', await doc.generateAsync({ type: 'nodebuffer' }),
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    members.txt = file('plain.txt', lines(616).join('\n'), 'text/plain');
    members.bad = file('broken.pdf', 'Не PDF', 'application/pdf');
    members.unsupported = file('unsupported.xyz', 'Данные', 'application/octet-stream');
    return members;
  } finally { await page.close(); }
}

export async function workbook() {
  const zip = new JSZip();
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  zip.file('xl/workbook.xml', '<workbook xmlns="' + ns + '" xmlns:r="' + rel + '">' +
    '<sheets><sheet name="Продажа" sheetId="1" r:id="r1"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="r1" Type="' + rel + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  zip.file('xl/sharedStrings.xml', '<sst xmlns="' + ns + '"><si><t>4 444 444</t></si></sst>');
  zip.file('xl/styles.xml', '<styleSheet xmlns="' + ns + '"><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>');
  const inline = (ref, text) => '<c r="' + ref + '" t="inlineStr"><is><t>' + text + '</t></is></c>';
  const content = [
    '<c r="B2" t="s"></c>',
    '<c r="B3" t="e"><v>#N/A</v></c>',
    '<c r="B4" t="s"><v>99</v></c>',
    '<c r="B5"><f>3+5</f><v>8</v></c>',
    '<c r="B6" t="s"><v>0</v></c>',
    '<c r="B7"><v>4300000</v></c>'
  ].map((price, index) => {
    const n = index + 2;
    return '<row r="' + n + '">' + inline('A' + n, 'Тольятти, ул. Учебная, д. ' + (900 + n)) + price +
      '<c r="C' + n + '"><v>65.25</v></c><c r="D' + n + '" s="1"><v>' +
      (n === 7 ? '60.5' : '46023.25') + '</v></c></row>';
  }).join('');
  zip.file('xl/worksheets/sheet1.xml', '<worksheet xmlns="' + ns + '"><sheetData><row r="1">' +
    inline('A1', 'Адрес') + inline('B1', 'Цена') + inline('C1', 'Площадь') + inline('D1', 'Дата публикации') +
    '</row>' + content + '</sheetData></worksheet>');
  return file('book.xlsx', await zip.generateAsync({ type: 'nodebuffer' }),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
