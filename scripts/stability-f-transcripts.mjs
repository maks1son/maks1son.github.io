// Материал только тестовый. Проверка причин ошибок, не новая метрика blind.
// Оставляем method=ocr и момент разбора неизменными. Меняется только строка:
// реальный выход OCR или исходная расшифровка до растеризации.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const [corpus,run,output,override]=process.argv.slice(2);
assert.ok(output,'CORPUS RUN OUTPUT.json [PARSER_SHA]');
const read=async file=>JSON.parse(await readFile(file,'utf8'));
const labels=await read(join(corpus,'material','labels.json'));
const positions=await read(join(run,'positions-private.json'));
const metrics=await read(join(run,'metrics.json'));
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(digest(await readFile(join(corpus,'material','labels.json'))),metrics.labelsSha256);
assert.equal(digest(await readFile(join(corpus,'corpus-files.sha256'))),metrics.manifestSha256);
const commit=override||metrics.commit;
assert.match(commit,/^[0-9a-f]{40}$/);
const root=await mkdtemp(join(tmpdir(),'stability-transcript-'));
await writeFile(join(root,'package.json'),'{"type":"module"}');
for(const kind of ['listing','notation','adapters','deal']){
 const name='import-'+kind+'.js';
 const source=execFileSync('git',['show',commit+':src/night/'+name]);
 await writeFile(join(root,name),source);
}
const {parseOffer}=await import(pathToFileURL(join(root,'import-listing.js')));
// Критерии сравнения полей из замороженного scripts/next-f-holdout.mjs.
const numeric=new Set(['price','quotedPerSqm','area','livingArea','kitchenArea','rooms','floor','totalFloors','yearBuilt']);
const num=v=>typeof v==='number'?v:Number(String(v).trim().replace(/\s/g,'').replace(',','.'));
const missing = v => v == null || typeof v==='number' && !Number.isFinite(v) ||
  typeof v==='string' && /^(?:\s*|[-—–]|неизвестно|не указан[оа]?|нет данных)$/iu.test(v.trim());
function normalizeWords(v){
  return String(v).normalize('NFC').toLowerCase().replace(/ё/g,'е').trim();
}
function normalizeAddress(v){
  return normalizeWords(v)
    .replace(/(^|[\s,])(?:город|г\.|дом|д\.)\s*/gu,'$1')
    .replace(/(^|[\s,])(?:улица|ул\.)(?=\s|$)/gu,'$1ул')
    .replace(/(^|[\s,])(?:пер\.|переулок)(?=\s|$)/gu,'$1пер')
    .replace(/(^|[\s,])(?:проспект|просп\.|пр-т)(?=\s|$)/gu,'$1просп')
    .replace(/(^|[\s,])(?:набережная|наб\.)(?=\s|$)/gu,'$1наб')
    .replace(/(^|[\s,])(?:тупик|туп\.)(?=\s|$)/gu,'$1туп')
    .replace(/(^|[\s,])(?:корпус|корп\.|к\.)(?=\s|$)/gu,'$1корп')
    .replace(/[,.]/g,' ').replace(/\s*[/]\s*/g,'/').replace(/\s+/g,' ').trim();
}
function normalizeMaterial(v){
  const n=normalizeWords(v);
  if(/^кирпичн?([ыойяеа]+)?$/u.test(n)) return 'кирпич';
  if(/^панел[ьиьн]([ьныойяеа]+)?$/u.test(n)) return 'панель';
  if(/^монолитн?([ыойяеа]+)?$/u.test(n)) return 'монолит';
  return n;
}
function equal(key,x,y){
  if(numeric.has(key)) return Math.abs(num(x)-num(y)) < 1e-6;
  if(key==='address') return normalizeAddress(x)===normalizeAddress(y);
  if(key==='wallMaterial') return normalizeMaterial(x)===normalizeMaterial(y);
  if(key==='studio') return x===y || typeof y==='string' && (x?/^(?:да|true|студия)$/iu:/^(?:нет|false)$/iu).test(y);
  return normalizeWords(x)===normalizeWords(y);
}
function slot(key,expected,actual){
  if(key==='source' && normalizeWords(actual)==='открытый рынок') actual=null;
  if(missing(expected)) return missing(actual)?'absentCorrect':'falseAbsent';
  if(missing(actual)) return 'missing';
  return equal(key,expected,actual)?'correct':'wrong';
}
const result={parser:commit,ocr:metrics.commit,manifest:metrics.manifestSha256,total:{},fields:{},examples:[]};
const okay=s=>['correct','absentCorrect'].includes(s);
const imageRows=labels.items.filter(x=>x.medium==='image');
assert.equal(imageRows.length,24);
const increment=(row,what)=>row[what]=(row[what]||0)+1;
for(const row of imageRows){
 const observed=positions.find(p=>p.id===row.id);
 assert.ok(row.transcript&&observed?.ocrText);
 const parse=text=>parseOffer(text,{method:'ocr',now:labels.asOf}).fields;
 const candidate=parse(observed.ocrText),clean=parse(row.transcript);
 for(const key of labels.scored){
  const exp=row.expected[key],raw=slot(key,exp,candidate[key]),pure=slot(key,exp,clean[key]);
  if(!override)assert.equal(raw,observed.slots[key],row.id+' '+key+' отличается от браузера');
  const cause=okay(raw)?(okay(pure)?'bothCorrect':'onlyTranscriptError'):
   okay(pure)?'recognitionDependent':'persistsOnTranscript';
  const stats=(result.fields[key]??={});
  for(const scope of [result.total,stats]){
   increment(scope,cause);increment(scope,'ocr_'+raw);increment(scope,'transcript_'+pure);
  }
  if(cause!=='bothCorrect')result.examples.push({id:row.id,key,exp,raw,pure,cause,
   recognized:candidate[key]??null,transcribed:clean[key]??null});
 }
}
await writeFile(output,JSON.stringify(result,null,2)+'\n');
console.log(commit,result.total);
