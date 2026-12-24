import test from 'node:test';
import assert from 'node:assert/strict';
import { publisherEdition } from '../src/night/calc17/citation-links.js';
import { publishedValue } from '../src/night/calc17/published-values.js';
import {evaluateRule} from '../src/night/calc17/catalog-rules.js';
test('each quotation links to the correct official edition, without upgrading the quote',()=>{
 for (const [seed,host,path] of [['b0','inform-ocenka.ru','/product/'],['s20','statrielt.ru','/statistika-na-01-01-2024g'],['a32','statrielt.ru','/statistika-rynka/statistika-na-01-04-2026-g']]) {
   const row=publishedValue(seed), link=new URL(publisherEdition(row));assert.equal(link.hostname,host);
   assert.ok(link.pathname.startsWith(path));assert.notEqual(new URL(row.url).hostname,host);
   assert.equal(evaluateRule(row,{valuationDate:'2026-12-18'}).status,'blocked');
 }
 assert.equal(publisherEdition({publisher:'СтатРиелт',catalogueId:'учебный'}),'');
});
test('supplied geography never shows an implementation key to the appraiser',()=>{
 const r={verified:true,publicationDate:'2020-03-01',periodFrom:'2019-01-01',periodTo:'2019-12-31',conditions:{key:'priceZone',op:'eq',value:'А'}};
 assert.match(evaluateRule(r,{valuationDate:'2020-05-01',priceZone:'Б'}).reasons.join(' '),/Ценовая зона: Б/);
});
