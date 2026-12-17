import { BOOK_CASE, BOOK_KEY, emptyBook, validateBook } from "./library-model.js";

function requireThat(condition,message){ if(!condition)throw new Error(message); }
const bytesToHex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
async function digest(blob){
  if(!globalThis.crypto?.subtle)throw new Error("Проверка SHA-256 недоступна. Используйте локальный адрес или HTTPS.");
  return bytesToHex(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()));
}
const badFile="Оригинал источника отсутствует, повреждён или не соответствует версии.";
const conflict="База знаний изменилась в другой вкладке. Ваши поля не записаны. Сохраните их отдельно и обновите список.";
const belongs=(entry,kind)=>entry?.kind===kind && Array.isArray(entry.caseId) &&
  entry.caseId.length===2 && entry.caseId[0]===BOOK_CASE[0] && entry.caseId[1]===BOOK_CASE[1];
async function decode(index){
  if(!index)return emptyBook();
  requireThat(index.id===BOOK_KEY && belongs(index,"calc17-register") &&
    index.blob instanceof Blob && index.blob.size===index.size &&
    await digest(index.blob)===index.sha256,"Нарушена контрольная сумма базы знаний. Исходные данные не перезаписаны.");
  const book=validateBook(JSON.parse(await index.blob.text()));
  requireThat(index.revision===book.revision,"Ревизия базы знаний не совпадает с содержимым.");
  return book;
}
async function checkOriginal(record,rule) {
  requireThat(belongs(record,"calc17-original") && record.id===rule.attachmentId &&
    record.blob instanceof Blob && record.blob.size===record.size && record.size>0 &&
    record.sha256===rule.attachmentHash && await digest(record.blob)===record.sha256,badFile);
  return record;
}
// Verify the private workspace section before switching generations, not after restore.
export async function checkLibraryArchive(files) {
  const rows=files.filter(({key,value})=>String(key).startsWith("calc17:") ||
    (Array.isArray(value?.caseId) && value.caseId[0]==="calc17")).map(v=>v.value);
  if(!rows.length)return;
  const book=await decode(rows.find(x=>x.id===BOOK_KEY));
  const byId=new Map(rows.map(v=>[v.id,v]));
  const verified=new Set();
  for(const rule of book.versions){
    if(!rule.attachmentId)continue;
    const row=byId.get(rule.attachmentId);
    requireThat(row && row.sha256===rule.attachmentHash,badFile);
    if(!verified.has(row.id))await checkOriginal(row,rule);
    verified.add(row.id);
  }
  requireThat(rows.length===verified.size+1 && byId.has(BOOK_KEY),"В копии есть файлы без связанной версии источника.");
}

export { digest, badFile, conflict, belongs, decode, checkOriginal };
