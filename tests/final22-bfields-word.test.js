import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';
import JSZip from 'jszip';
import {syntheticCase} from '../scripts/pilot-e-fixtures.mjs';
register('data:text/javascript,'+encodeURIComponent('export function load(u,c,n){if(u.endsWith("?url")||u.endsWith(".css"))return{format:"module",source:"export default "+JSON.stringify(u),shortCircuit:true};return n(u,c)}'));
const {exportApartmentReport}=await import('../src/night/word.js');
const template=readFileSync(new URL('../public/templates/rusocenka_apartment_template.docx',import.meta.url));
const cells=(table)=>[...table.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map(([row])=>[...row.matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].map(([cell])=>[...cell.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].map(([line])=>[...line.matchAll(/<w:t\b[^>]*>([^<]*)<\/w:t>/g)].map(m=>m[1]).join('')).filter(Boolean).join('\n')));
test('FINAL-22 B: both actual comparison tables preserve the same target balcony details as the property card',async t=>{
  globalThis.window={};t.after(()=>delete globalThis.window);t.mock.method(globalThis,'fetch',async()=>new Response(template));
  const two=[
    {type:'balcony',glazing:'partial',comment:'Учебные створки'},
    {type:'balcony',glazing:'open',comment:''},
    {type:'loggia',glazing:'unknown',comment:''}
  ];
  for (const [presence,outdoor,outdoorNote,want] of [
    ['да',two,'Учебный обмер','Балконов: 2; Лоджий: 1\nБалкон 1: частичное остекление; Учебные створки\nБалкон 2: без остекления\nЛоджия 1: остекление не указано\nУчебный обмер'],
    ['да',[{type:'balcony',glazing:'unknown',comment:''}],'','Балконов: 1\nБалкон 1: остекление не указано'],
    ['нет',two,'не выводить','Нет'],
    ['',two,'не выводить','—']
  ]) {
    const item=syntheticCase();item.objectData.balcony=presence;item.objectData.objectCard={schema:1,outdoor,outdoorNote};
    const analogStates=['да','нет',''];item.analogs.forEach((a,i)=>{a.selected=i<3;a.balcony=analogStates[i]??''});
    const bytes=await exportApartmentReport(item.objectData,item.analogs,null,{isDraft:true,skipDownload:true});
    const doc=await JSZip.loadAsync(bytes,{checkCRC32:true}),xml=await doc.file('word/document.xml').async('text');
    const tables=[...xml.matchAll(/<w:tbl\b[\s\S]*?<\/w:tbl>/g)].map(m=>cells(m[0]));
    assert.equal(tables[14].find(a=>a[0]==='Балкон/лоджия')?.[1],want,'сверка объекта');
    for (const i of [18,19]) {
      const row=tables[i].find(a=>a[1]==='Наличие балкона/лоджии');
      assert.equal(row?.[2],want,'таблица '+i);
      assert.deepEqual(row?.slice(3,6),['да','нет','—'],'аналоги не преобразованы, таблица '+i);
    }
  }
});
