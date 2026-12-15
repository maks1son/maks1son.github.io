import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

const read = file => readFileSync(new URL('../'+file,import.meta.url));
test('Рабочее место и офлайн-кеш используют один проверенный шаблон Word',()=>{
  const digest = createHash('sha256').update(read('public/templates/rusocenka_apartment_template.docx')).digest('hex');
  for(const name of ['word.js','offline-worker.js']){
    assert.ok(read('src/night/'+name).toString().includes(digest),name);
  }
});
test('Русская модель распознавания поставляется локально и распаковывается',()=>{
  assert.ok(gunzipSync(read('public/ocr/rus-v1/rus.traineddata.gz')).length>1e6);
});
test('Восстановленные модули не зависят от имён файлов предыдущей сборки',()=>{
  const source = read('src/night/quality.js').toString();
  assert.match(source,/calculateValuation as \w+.*from "\.\.\/model.js"/);
  const files = readdirSync(new URL('../src/night/',import.meta.url));
  for (const file of files.filter(f=>f.endsWith('.js'))) {
    const code = read('src/night/'+file).toString();
    for (const [,name] of code.matchAll(/import\(["']\.\/([^"']+\.js)["']\)/g)) {
      assert.ok(files.includes(name),file+' → '+name);
    }
  }
});
