// Frozen evaluator: no imports from the parser for scoring. Local Vite + Chromium only.
// node scripts/next-f-holdout.mjs TARGET_GIT_DIR PRIVATE_CORPUS_DIR RESULT_DIR
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { cpus, platform, release, arch } from 'node:os';
import { createServer } from 'vite';
import { performance } from 'node:perf_hooks';

assert.equal(process.argv.length,5,'TARGET_GIT_DIR PRIVATE_CORPUS_DIR RESULT_DIR');
const [target, frozen, output] = process.argv.slice(2).map(p=>resolve(p));
assert.notEqual(frozen, target);
assert.notEqual(output, frozen);
const git = args=>execFileSync('git',['-C',target,...args],{encoding:'utf8'}).trim();
const commit=git(['rev-parse','HEAD']), tree=git(['rev-parse','HEAD^{tree}']);
assert.equal(git(['status','--porcelain','--untracked-files=no']), '', 'Проверять только известное неизменное рабочее дерево');
const hash = data=>createHash('sha256').update(data).digest('hex');
const lock=await readFile(join(frozen,'corpus-files.sha256'),'utf8');
const read = file=>readFile(join(frozen,'material',basename(file)));
const lockEntries=Object.fromEntries(lock.trimEnd().split('\n').map(line=>{
  const match=/^([a-f0-9]{64})  material\/([^/]+)$/.exec(line);
  assert.ok(match,'Зафиксированный манифест содержит только плоскую папку материала');
  return [match[2],match[1]];
}));
const labelsBytes=await read('labels.json');
assert.equal(hash(labelsBytes),lockEntries['labels.json'],'Изменена разметка');
const labels=JSON.parse(labelsBytes);
assert.equal(labels.items.length,84);
assert.equal(Object.keys(lockEntries).length,85);
assert.ok(labels.synthetic && labels.version===1);
const formats=['avito','cian','domclick','volga','yandex','other'];
const media=['text','image'];
assert.equal(new Set(labels.items.map(row=>row.id)).size,84);
for(const format of formats) for(const [medium,n] of [['image',4],['text',10]]){
  assert.equal(labels.items.filter(r=>r.medium===medium && r.format===format).length,n);
}
const materials=new Map();
for(const row of labels.items){
  assert.deepEqual(Object.keys(row.expected),labels.scored);
  const bytes=await read(row.file);
  assert.equal(hash(bytes),lockEntries[row.file],'Изменён входной материал');
  materials.set(row.id,bytes);
}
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
const counts = () => ({correct:0,missing:0,wrong:0,falseAbsent:0,absentCorrect:0});
function add(group,result){
  for(const key of labels.scored) group[key][result.slots[key]]++;
}
function metrics(c){
  const present=c.correct+c.missing+c.wrong;
  const extracted=c.correct+c.wrong+c.falseAbsent;
  const absent=c.falseAbsent+c.absentCorrect;
  return {...c,present,extracted,absent,precision:extracted?c.correct/extracted:null,
    recall:present?c.correct/present:null,falseAbsentRate:absent?c.falseAbsent/absent:null};
}
function summary(results){
  const group=()=>Object.fromEntries(labels.scored.map(key=>[key,counts()]));
  const scopes={all:group()};
  for(const medium of media){
    scopes[medium]=group();
    for(const format of formats) scopes[medium+'/'+format]=group();
  }
  for(const result of results){
    for(const name of ['all',result.medium,result.medium+'/'+result.format]) add(scopes[name],result);
  }
  const combined = {...Object.fromEntries(Object.entries(scopes).map(([name,value])=>{
    const total=counts();
    for(const raw of Object.values(value)) for(const key of Object.keys(total)) total[key]+=raw[key];
    return [name,{total:metrics(total),fields:Object.fromEntries(Object.entries(value).map(([k,c])=>[k,metrics(c)]))}];
  }))};
  return combined;
}
function stats(values){
  const sorted=[...values].sort((a,b)=>a-b);
  const middle=Math.floor(sorted.length/2);
  return {count:sorted.length,
    p50:sorted.length ? sorted.length%2 ? sorted[middle] : (sorted[middle]+sorted[middle-1])/2 : null,
    p95:sorted.length>=20?sorted[Math.ceil(sorted.length*.95)-1]:null,
    samples:values};
}

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const server=await createServer({root:target,configFile:join(target,'vite.config.js'),logLevel:'error',
  server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false}});
let browser;
await mkdir(output,{recursive:true});
try {
  await server.listen();
  const url='http://127.0.0.1:'+server.httpServer.address().port;
  browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Europe/Samara',
    serviceWorkers:'block',reducedMotion:'reduce'});
  const external=[], warnings=[];
  await context.route(/^https?:\/\//i,route=>{
    const href=new URL(route.request().url());
    if(href.origin!==url){external.push(href.origin);return route.abort('blockedbyclient');}
    if(href.pathname==='/__closed_qa') return route.fulfill({contentType:'text/html; charset=utf-8',body:'<!DOCTYPE html><meta charset="utf-8"><title>Контроль качества</title>'});
    return route.continue();
  });
  const page=await context.newPage();
  page.on('pageerror',e=>warnings.push(e.message));
  page.on('response',r=>{if(r.url().startsWith(url)&&r.status()>=400) warnings.push(r.status()+' '+new URL(r.url()).pathname);});
  await page.goto(url+'/__closed_qa',{waitUntil:'domcontentloaded'});
  const warm=await page.evaluate(async () => {
    const {parseOffer}=await import('/src/night/import-listing.js');
    const {readImage}=await import('/src/night/import-files.js');
    if(typeof parseOffer!=='function'||typeof readImage!=='function') throw Error('Нужны исходные неизменяемые API');
    return [typeof parseOffer,typeof readImage];
  });
  const start=new Date().toISOString();
  const results=[];
  for(const row of labels.items){
    const material=materials.get(row.id);
    let response, processingFailure;
    const began=performance.now();
    try{
      response=await page.evaluate(async ({method,payload,now})=>{
        const {parseOffer}=await import('/src/night/import-listing.js');
        let source=payload;
        let ocrMs=null;
        if(method==='ocr'){
          const {readImage}=await import('/src/night/import-files.js');
          const buffer=Uint8Array.from(atob(payload),b=>b.charCodeAt(0));
          const t=performance.now();
          source=await readImage(new Blob([buffer],{type:'image/png'}),
            {signal:AbortSignal.timeout(90000),progress(){}});
          ocrMs=performance.now()-t;
        }
        if(typeof source!=='string') throw Error('Ожидался распознанный текст');
        const t=performance.now();
        const intake=parseOffer(source,{now,method});
        return {fields:intake.fields,evidence:intake.evidence,ocrText:method==='ocr'?source:undefined,
          parseMs:performance.now()-t,ocrMs};
      },{now:labels.asOf,method:row.medium==='image'?'ocr':'text',
        payload:row.medium==='image'?material.toString('base64'):material.toString('utf8')});
    }catch(e){ processingFailure=e.message.slice(0,600);response={fields:{},evidence:{}}; }
    const slots=Object.fromEntries(labels.scored.map(key=>[key, slot(key,row.expected[key],response.fields[key])]));
    const derived= row.expected.price>0 && row.expected.area>0 ? Math.round(row.expected.price*100/row.expected.area)/100 : null;
    const actualDerived=response.evidence.perSqm?.value;
    results.push({id:row.id,format:row.format,medium:row.medium,case:row.case,slots,derived,actualDerived,
      derivedSlot:slot('price',derived,actualDerived),elapsedMs:performance.now()-began,processingFailure,...response});
    if(results.length%12===0) console.log(results.length+' / '+labels.items.length);
  }
  const end=new Date().toISOString();
  const aggregate=summary(results);
  const parse=Object.fromEntries(media.map(m=>[m,stats(results.filter(r=>r.medium===m&&r.parseMs!=null).map(r=>r.parseMs))]));
  const ocr=stats(results.filter(r=>r.ocrMs!=null).map(r=>r.ocrMs));
  const failures=results.filter(r=>r.processingFailure).map(({id,processingFailure})=>({id,processingFailure}));
  const calculation=counts();
  for(const r of results) calculation[r.derivedSlot]++;
  const report={version:1,commit,tree,manifestSha256:hash(lock),labelsSha256:hash(labelsBytes),
    judgeSha256:hash(await readFile(new URL(import.meta.url))),
    parserApis:warm,samples:{total:84,text:60,image:24},asOf:labels.asOf,
    browser:browser.version(),node:process.version,platform:[platform(),release(),arch()].join(' '),
    cpu:cpus()[0]?.model,cores:cpus().length,start,end,aggregate,calculation:metrics(calculation),
    ms:{parse,ocr},failures,warnings,external};
  // Detailed raw OCR and field outputs remain with the locked reference until evaluated SHA is fixed.
  await writeFile(join(output,'positions-private.json'),JSON.stringify(results,null,2)+'\n');
  await writeFile(join(output,'metrics.json'),JSON.stringify(report,null,2)+'\n');
  const brief=Object.fromEntries(['text','image'].map(m=>[m,report.aggregate[m].total]));
  console.log(JSON.stringify({commit,brief,failures:failures.length,warnings:warnings.length,external:external.length,ocrP50:ocr.p50,ocrP95:ocr.p95}));
  if(failures.length||warnings.length||external.length) process.exitCode=1;
  await context.close();
} finally { await browser?.close(); await server.close(); }
