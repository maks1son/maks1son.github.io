import { digest, badFile, conflict, belongs, decode, checkOriginal } from "./library-archive.js";
import { di, xU, Sr } from "../attachments.js";
import { de } from "../storage.js";
import {
  BOOK_CASE, BOOK_KEY, authorizedOriginal, validateBook, addVersion, amendBook, rulesForExport, snapshotRule
} from "./library-model.js";

const maxOriginal=50*1024**2;
const originalPrefix="calc17:original:";
async function quota(bytes){
  const {usage,quota}=await globalThis.navigator?.storage?.estimate?.().catch(()=>null) || {};
  if(Number.isFinite(usage) && Number.isFinite(quota) && quota-usage<bytes)
    throw new Error("В браузере недостаточно места. Создайте резервную копию, затем освободите место. База знаний не изменена.");
}
function requireThat(condition,message){
  if(!condition)throw new Error(message);
}
export async function readBook() {
  return decode(await xU(store=>de(store.get(BOOK_KEY))));
}
export async function readOriginal(rule,reproduce=false) {
  if(!rule?.attachmentId || !["local","appendix"].includes(rule.rights))return null;
  const [index,record]=await xU(store=>Promise.all([de(store.get(BOOK_KEY)),de(store.get(rule.attachmentId))]));
  const version=authorizedOriginal(await decode(index),rule,reproduce);
  return checkOriginal(record,version);
}
const mimeTypes={
  png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",pdf:"application/pdf",
  docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",txt:"text/plain",csv:"text/csv",tsv:"text/tab-separated-values"
};
async function newOriginal(file) {
  requireThat(file instanceof Blob && file.size>0 && file.size<=maxOriginal,"Для хранения выберите непустой файл до 50 МБ.");
  const suffix=file.name?.split(".").pop()?.toLowerCase();
  requireThat(Object.hasOwn(mimeTypes,suffix),"Формат оригинала не поддерживается. Сохраните строку без файла.");
  const mime=mimeTypes[suffix];
  const bytes=new Uint8Array(await file.arrayBuffer());
  const signature={png:[137,80,78,71,13,10,26,10],jpg:[255,216,255],jpeg:[255,216,255],pdf:[37,80,68,70,45],docx:[80,75],xlsx:[80,75]};
  requireThat(bytes.length===file.size && (signature[suffix] || []).every((v,i)=>bytes[i]===v),
    "Содержимое файла не соответствует расширению. Исходник не прикреплён.");
  // Detach from the File handle: moving the user's original must not break a release.
  const blob=new Blob([bytes],{type:mime});
  return {id:originalPrefix+crypto.randomUUID(),caseId:BOOK_CASE,kind:"calc17-original",createdAt:new Date().toISOString(),
    name:file.name.replace(/[\x00-\x1f\\/:*?"<>|]/g,"_").slice(-220),mime,size:blob.size,blob,sha256:await digest(blob)};
}
async function persist(original,book,attachment) {
  const blob=new Blob([JSON.stringify(validateBook(book))],{type:"application/json"});
  await quota(blob.size*2+(attachment?.size || 0));
  const row={id:BOOK_KEY,caseId:BOOK_CASE,kind:"calc17-register",createdAt:new Date().toISOString(),revision:book.revision,
    name:"CALC-17.json",mime:blob.type,size:blob.size,sha256:await digest(blob),blob};
  const priorDigest=original.revision ? await digest(new Blob([JSON.stringify(original)])) : null;
  // Only IDB requests below this boundary. Hashing or file reads here would
  // allow the browser to finish the transaction prematurely.
  await di(BOOK_CASE,async (records,store)=>{
    const prior=records.find(r=>r.id===BOOK_KEY);
    requireThat((prior?.revision || 0)===original.revision && (prior?.sha256 ?? null)===priorDigest &&
      book.revision===original.revision+1,conflict);
    const used=new Set(book.versions.map(x=>x.attachmentId).filter(Boolean));
    for(const id of used)requireThat(records.some(v=>v.id===id && belongs(v,"calc17-original")) || attachment?.id===id,badFile);
    if(attachment && used.has(attachment.id))await de(store.add(attachment));
    for(const record of records){
      if(belongs(record,"calc17-original") && record.id.startsWith(originalPrefix) && !used.has(record.id))
        await de(store.delete(record.id));
    }
    await de(prior ? store.put(row) : store.add(row));
  });
  Sr.notify();
  return book;
}
export async function saveRule(original,input,{previous,author,file,retain}={}) {
  let attachment=null;
  if(["local","appendix"].includes(input.rights)){
    if(file){await quota(file.size);attachment=await newOriginal(file);}
    else if(retain)attachment=await readOriginal(original.versions.find(x=>x.versionId===retain));
  }
  const result=addVersion(original,input,{previous,author,attachment});
  await persist(original,result.book,file?attachment:null);
  return result;
}
export async function changeRule(original,id,action,author) {
  return persist(original,amendBook(original,id,action,author));
}
export async function appendixFiles(calculation){
  if(!calculation?.calc17)return [];
  return Promise.all(rulesForExport(calculation).map(async source=>{
    const row=await readOriginal(source,true);
    return {id:row.id,kind:"calc17",name:row.name,mime:row.mime,type:row.mime,
      size:row.size,createdAt:row.createdAt,blob:row.blob,versionId:source.versionId,rule:snapshotRule(source)};
  }));
}
