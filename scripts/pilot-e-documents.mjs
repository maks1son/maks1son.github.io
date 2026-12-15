// Read generated OOXML, not screen strings or a reimplementation of the model.
// No network or office automation. Checks formula text and stored XLSX values.
import JSZip from "jszip";
import assert from "node:assert/strict";
import { calculateValuation } from "../src/model.js";
const clean = str => str.replace(/[\s\u00a0\u202f]/g,"").replace(",",".");
const wordText = xml => Array.from(xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g),m=>m[1]).join("");
function sheetCell(xml, ref) {
  const match = xml.match(new RegExp('<c r="'+ref+'"[^>]*>([\\s\\S]*?)</c>'));
  assert.ok(match,"Не найдена ячейка "+ref);
  return {
    value:Number(match[1].match(/<v>(.*?)<\/v>/)?.[1]),
    formula:match[1].match(/<f>(.*?)<\/f>/)?.[1],
    text:match[1].match(/<t(?:\s[^>]*)?>(.*?)<\/t>/)?.[1]
  };
}
const asBytes = value => value instanceof Blob ? value.arrayBuffer() : value;
const zip = async data => JSZip.loadAsync(await asBytes(data),{checkCRC32:true});
export async function assertDocumentPair(item,word,excel,{draft=false}={}) {
  const o = item.objectData;
  const result = calculateValuation(o,item.analogs,o.tradeAdjustment);
  const numbers = item.analogs.map((a,i)=>a.selected ? i+1 : null).filter(Boolean);
  const doc = await zip(word);
  const main = await doc.file("word/document.xml").async("text");
  const headers = await Promise.all(doc.file(/^word\/(?:header|footer)\d*\.xml$/).map(file=>file.async("text")));
  assert.equal(headers.some(xml=>wordText(xml).includes("ПРОЕКТ (ЧЕРНОВИК)")),draft);
  const tables = main.match(/<w:tbl(?:\s[^>]*)?>[\s\S]*?<\/w:tbl>/g);
  const rows = table => Array.from(tables[table].matchAll(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g),
    tr=>Array.from(tr[0].matchAll(/<w:tc(?:\s[^>]*)?>[\s\S]*?<\/w:tc>/g),tc=>wordText(tc[0])));
  const selected = rows(18);
  const calculation = rows(19);
  const shares = rows(22);
  const compare = (table,row,values) => {
    const actual = table[row].slice(-values.length).map(clean);
    assert.deepEqual(actual,values.map(v=>clean(String(v))),"Строка "+row+" в Word: "+actual.join(", "));
  };
  compare(selected,0,numbers.map(i=>"Аналог №"+i));
  compare(calculation,0,numbers.map(i=>"Аналог №"+i));
  compare(selected,6,result.rows.map(a=>a.address));
  compare(selected,14,result.rows.map(a=>a.price));
  for (const [row,key] of [[1,"price"],[3,"initialPricePerSqm"],[5,"priceAfterTrade"],[20,"priceAfterFinish"],
    [23,"priceAfterWall"],[29,"priceAfterFloor"],[32,"finalAdjustedPrice"],[40,"correctionsCount"]]) {
    compare(calculation,row,result.rows.map(a=>a[key]));
  }
  for (const [row,key] of [[4,"tradeAdjustment"],[19,"finishAdj"],[22,"wallAdj"],[28,"floorAdj"],[31,"areaAdj"]]) {
    const values = calculation[row].slice(-numbers.length).map(value=>Number(clean(value).replace("%","").replace("−","-")));
    assert.deepEqual(values,result.rows.map(a=>a[key]),"Поправка "+key+" в Word");
  }
  assert.equal(Number(clean(calculation[42][2])),result.pricePerSqm);
  assert.ok(clean(calculation[43][2]).endsWith(String(result.total)));
  if (result.shares.length) {
    compare(shares,2,result.shares.map(sh=>sh.shareFraction));
    compare(shares,3,result.shares.map(sh=>sh.nominal));
    compare(shares,6,result.shares.map(sh=>sh.rounded));
  }
  const xlsx = await zip(excel);
  const worksheets = xlsx.file(/^xl\/worksheets\/sheet\d+\.xml$/);
  assert.ok(worksheets.length>=7);
  const sheet = async no => xlsx.file("xl/worksheets/sheet"+no+".xml").async("text");
  for (const worksheet of worksheets) {
    const xml = await worksheet.async("text");
    assert.equal(sheetCell(xml,"A1").text.includes("ПРОЕКТ (ЧЕРНОВИК)"),draft);
  }
  const [approach,offers,adjustments] = await Promise.all([sheet(1),sheet(5),sheet(6)]);
  const cell = ref=>sheetCell(approach,ref);
  for (const [i,row] of result.rows.entries()) {
    const col = String.fromCharCode(67+i);
    assert.equal(cell(col+"10").text,"Аналог №"+numbers[i]);
    assert.equal(cell(col+"11").text,row.address);
    assert.equal(sheetCell(offers,"A"+(i+4)).value,numbers[i]);
    assert.equal(sheetCell(adjustments,"A"+(i*5+4)).value,numbers[i]);
    for (const [delta,key] of [[5,"finishAdj"],[6,"wallAdj"],[7,"floorAdj"],[8,"areaAdj"]]) {
      assert.equal(sheetCell(adjustments,"D"+(i*5+delta)).text.includes("Вручную"),
        Number.isFinite(item.analogs[numbers[i]-1][key]),"Источник поправки в Excel: "+key);
    }
    for (const [r,v] of [[12,row.price],[13,row.area],[14,row.rawPricePerSqm],[15,row.tradeAdjustment/100],
      [16,row.audit.pTrade],[17,row.finishAdj/100],[18,row.audit.pFinish],[19,row.wallAdj/100],
      [20,row.audit.pWall],[21,row.floorAdj/100],[22,row.audit.pFloor],[23,row.areaAdj/100],
      [24,row.finalAdjustedPrice],[25,row.correctionsCount],[26,row.weight]]) {
      assert.equal(cell(col+r).value,v,"Excel "+col+r);
    }
    for (const r of [14,16,18,20,22]) assert.doesNotMatch(cell(col+r).formula,/ROUND/);
    assert.equal(cell(col+"24").formula,"ROUND("+col+"22*(1+"+col+"23),0)");
  }
  assert.equal(cell("B29").value,result.pricePerSqm);
  assert.equal(cell("B30").value,result.variationCoeff/100);
  assert.equal(cell("B31").value,result.total);
  assert.match(cell("B29").formula,/ROUND\(SUM\(/);
  assert.equal(cell("B31").formula,"ROUND(B29*$B$5,-3)");
  for (const [i,share] of result.shares.entries()) {
    assert.equal(cell("E"+(34+i)).value,share.rounded);
    assert.equal(cell("D"+(34+i)).value,share.num/share.den);
  }
  return {numbers,total:result.total,pricePerSqm:result.pricePerSqm,tables:tables.length,
    sheets:worksheets.length,shares:result.shares.map(s=>s.rounded)};
}
