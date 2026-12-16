import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import JSZip from 'jszip';
test('Аналитическая сверка: пустая книга, без внешних ссылок и без процентов от нуля',async()=>{
 const root=new URL('../docs/stability-reconciliation/EMPTY-CASE/',import.meta.url);
 const entries=await readdir(root,{withFileTypes:true});
 const folders=entries.filter(item=>item.isDirectory());
 assert.equal(folders.length,8);
 for(const dir of folders) assert.deepEqual((await readdir(new URL(dir.name+'/',root))).filter(x=>x!=='.gitkeep'),[]);
 const zip=await JSZip.loadAsync(await readFile(new URL('COMPARE.xlsx',root)),{checkCRC32:true});
 assert.equal(zip.file(/externalLinks|vbaProject|connections[.]xml|customXML/iu).length,0);
 const sheets=await zip.file('xl/workbook.xml').async('text');
 assert.equal((sheets.match(/<sheet /gu)||[]).length,7);
 assert.match(sheets,/Расхождения/u);
 const xml=await zip.file('xl/worksheets/sheet5.xml').async('text');
 assert.equal((xml.match(/<f>/gu)||[]).length,400);
 for(let i=5;i<=204;++i) {
   assert.ok(xml.includes('<f>IF(COUNT(H'+i+':I'+i+')=2,H'+i+'-I'+i+',"")</f>'));
   assert.ok(xml.includes('<f>IF(AND(COUNT(H'+i+':I'+i+')=2,I'+i+'&lt;&gt;0),J'+i+'/I'+i+',"")</f>'));
 }
});
