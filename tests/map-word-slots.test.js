import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import JSZip from 'jszip';
import { fitMapSnapshots } from '../src/map/word-slots.js';
import { renderPrintableReport } from '../src/print.js';
import { defaultCases } from '../src/model.js';

const sample = {mapBinding:'map-v1:'+ 'a'.repeat(64),name:'Тольятти-план-2026-12-13-182530.png'};
const manual = {name:'Вручную.png'};
const slots = Array.from({length:4}, (_,i) => ({rid:'rId' + (73 + 2*i), base:'image' + (4+i)}));
async function template() {
  const zip = await JSZip.loadAsync(await readFile(new URL('../public/templates/rusocenka_apartment_template.docx',import.meta.url)));
  const xml = await zip.file('word/document.xml').async('string');
  const relsXml = await zip.file('word/_rels/document.xml.rels').async('string');
  return {zip, xml, relsXml};
}

test('Вставка в Word: собственный план без обрезки, старой выноски и чужих иллюстраций', async () => {
  const {zip, xml, relsXml} = await template();
  const fitted = fitMapSnapshots(zip,xml,relsXml,[sample],slots);
  assert.match(fitted.xml,/Рисунок 8\.3\. Объект оценки и аналоги на плане Тольятти/);
  assert.match(fitted.xml,/© OpenStreetMap contributors/);
  assert.match(fitted.xml,/<a:srcRect\/>/);
  assert.doesNotMatch(fitted.xml,/r:embed="rId7[579]"/);
  assert.equal((fitted.xml.match(/r:embed="rId73"/g) || []).length,1);
  assert.doesNotMatch(fitted.relsXml,/\bId="rId(?:7[4-9]|80)"/);
  assert.ok(zip.file('word/media/image4.png'));
  for (let i=5;i<=7;i++) assert.equal(zip.file('word/media/image'+i+'.png'),null);
});

test('Отчёт без карты сохраняет макет; ручной снимок не наследует подпись издателя, смешанные слоты независимы', async () => {
  const {zip, xml, relsXml} = await template();
  for (const maps of [[]]) {
    const unchanged = fitMapSnapshots(zip,xml,relsXml,maps,slots);
    assert.equal(unchanged.xml,xml);
    assert.equal(unchanged.relsXml,relsXml);
  }
  const fitted = fitMapSnapshots(zip,xml,relsXml,[manual,sample,manual,sample],slots);
  assert.equal((fitted.xml.match(/Объект оценки и аналоги на плане Тольятти/g)||[]).length,2);
  assert.match(fitted.xml,/Рисунок 8\.4\. Объект оценки и аналоги/);
  assert.match(fitted.xml,/Рисунок 8\.6\. Объект оценки и аналоги/);
  for (const i of [73,75,77,79]) assert.ok(fitted.xml.includes('r:embed="rId'+i+'"'));
  assert.equal((fitted.xml.match(/План, предоставленный оценщиком/g)||[]).length,2);
  for (const i of [74,76,78,80]) assert.ok(!fitted.relsXml.includes('Id="rId'+i+'"'));
});

test('Печатная версия выводит именно сохранённое вложение и не требует карты', () => {
  const c=defaultCases()[0];
  const plain=renderPrintableReport(c, {});
  const extra=renderPrintableReport(c, {}, {maps:[{name:'План 8.2',url:'blob:example'}]});
  assert.ok(!plain.includes('blob:example'));
  assert.ok(extra.includes('src="blob:example"'));
});
