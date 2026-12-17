// Keep the familiar JSON case exchange. Its additive, independently checked
// attachment is a *minimal* archive: only this case, its sealed issues and the
// originals referred to by those snapshots. No global staff list or settings.
import { ci, de, mm, sU, workspaceStorage, is as inspectRelease } from "./storage.js";
import { da, H4 } from "./common.js";
import { xU, prepareCaseAttachmentRows, Qo, tn } from "./attachments.js";
import { f as digestBlob } from "./workspace-zip.js";
import { collectSignerLinks, signerFileKey, isSignerRow } from "./signer-file-links.js";

const CASES = "rosocenka_cases_v4";
const TOO_LARGE = "Файл дела больше 256 МиБ. Используйте полную резервную копию.";
const DAMAGED = "Не удалось сверить комплект или историю дела. Данные не изменены.";
const CHANGED = "Дело или файлы изменились в другой вкладке. Откройте актуальную карточку.";
const MAX_BYTES = 256 * 1024 ** 2;
const check = (value, message = DAMAGED) => { if (!value) throw new Error(message); };
const hash = (value,signal) => digestBlob(new Blob([JSON.stringify(value)]),signal);
const emptyDatabases = () => Object.fromEntries(Object.entries(sU).map(([key,tables])=>
  [key,Object.fromEntries(tables.map(table=>[table,[]]))]));

async function readCaseHistory(id) {
  return ci.read(mm,async ({index,files})=>{
    const rows = await de(index.index("caseId").getAll(id));
    return {
      index:rows.map(value=>({key:value.id,value})),
      files:await Promise.all(rows.map(async row=>({key:row.id,value:await de(files.get(row.id))})))
    };
  });
}

// Old releases can have an earlier address or report number. A conflicting
// creation timestamp, however, means a different case has reused this ID.
function checkBelongsToCase(versions,caseItem) {
  for (const {value} of versions.index) check(value.caseId===caseItem.id);
  for (const {value} of versions.files) {
    const source=value?.snapshot?.caseItem;
    check(source?.id===caseItem.id);
    if (source.createdAt && caseItem.createdAt && source.createdAt!==caseItem.createdAt)
      check(Date.parse(source.createdAt)===Date.parse(caseItem.createdAt),
        "Обнаружен выпуск другого дела. Проверьте историю перед переносом.");
  }
}

function readData(blob,signal) {
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    const stop=()=>reader.abort();
    signal?.throwIfAborted();
    signal?.addEventListener("abort",stop,{once:true});
    reader.onloadend=()=>signal?.removeEventListener("abort",stop);
    reader.onload=()=>resolve(reader.result.split(",",2)[1]);
    reader.onerror=()=>reject(new Error(DAMAGED));
    reader.onabort=()=>reject(signal.reason);
    reader.readAsDataURL(blob);
  });
}

export async function withSignerTransfer(base,options={}) {
  const {caseItem} = base;
  const {signal} = options;
  signal?.throwIfAborted();
  const body = new Blob([JSON.stringify(base)]);
  check(body.size<=MAX_BYTES, TOO_LARGE);
  const databases = emptyDatabases();
  databases.versions = await readCaseHistory(caseItem.id);
  if (!caseItem.objectData?.signerSnapshot && !databases.versions.files.length) return base;
  checkBelongsToCase(databases.versions,caseItem);
  const links = collectSignerLinks({cases:[caseItem],releases:databases.versions.files});
  databases.attachments.attachments = await xU(store=>Promise.all([...links.keys()].map(async digest=>{
    const key = signerFileKey(digest);
    const value = await de(store.get(key));
    check(value,"Нет исходного документа оценщика. Восстановите комплект перед переносом.");
    return {key,value};
  })));
  const {createWorkspacePackage} = await import("./workspace-package.js");
  const {blob,sha256} = await createWorkspacePackage({local:{[CASES]:JSON.stringify([caseItem])},databases},options);
  check(body.size + 4*Math.ceil(blob.size/3) + 1024 <= MAX_BYTES, TOO_LARGE);
  const data = await readData(blob,signal);
  const caseSha256 = await digestBlob(body,signal);
  signal?.throwIfAborted();
  // Packaging may have taken a while. Refuse a mixture of an old case, a
  // newer release and attachments changed in another tab during that time.
  const latest = await ci.read(mm,({index})=>de(index.index("caseId").getAll(caseItem.id)));
  check(JSON.stringify(latest)===JSON.stringify(databases.versions.index.map(row=>row.value)),CHANGED);
  if (options.expectedAttachments) Qo(await tn(caseItem.id),options.expectedAttachments);
  signal?.throwIfAborted();
  const current = JSON.parse(workspaceStorage().getItem(CASES) || "[]").find(item=>item.id===caseItem.id);
  check(current && JSON.stringify(current)===JSON.stringify(caseItem),CHANGED);
  return {...base,signerTransfer:{version:1,caseSha256,sha256,data}};
}

export async function inspectSignerTransfer(payload,options={}) {
  const {signerTransfer:extra,...base}=payload;
  const {signal}=options;
  check(extra?.version===1 && typeof extra.data==="string" && extra.data.length && extra.data.length<=MAX_BYTES);
  check(await hash(base,signal)===extra.caseSha256);
  signal?.throwIfAborted();
  let binary;
  try { binary = atob(extra.data); } catch { throw new Error(DAMAGED); }
  const bytes = new Uint8Array(binary.length);
  for (let i=0; i<bytes.length; i++) bytes[i]=binary.charCodeAt(i);
  binary=null;
  const blob=new Blob([bytes]);
  check(await digestBlob(blob,signal)===extra.sha256);
  const {readWorkspacePackage}=await import("./workspace-package.js");
  const {snapshot}=await readWorkspacePackage(blob,options);
  check(Object.keys(snapshot.local).length===1 && snapshot.local[CASES]===JSON.stringify([base.caseItem]));
  const {databases}=snapshot;
  for (const [key,tables] of Object.entries(databases)) {
    if (key === "attachments" || key === "versions") continue;
    check(Object.values(tables).every(rows=>rows.length===0));
  }
  check(databases.attachments.attachments.every(({value})=>isSignerRow(value)));
  checkBelongsToCase(databases.versions,base.caseItem);
  return databases;
}

async function mergeVersions(current,incoming,signal) {
  const index = [...current.index], files = [...current.files];
  const saved = new Map(files.map(row=>[row.key,row.value]));
  const existing = new Map(index.map(row=>[JSON.stringify([row.value.caseId,row.value.createdAt]),row.key]));
  const source = new Map(incoming.files.map(row=>[row.key,row.value]));
  const remap = new Map();
  let last = index.reduce((highest,row)=>Math.max(highest,row.key),0);
  for (const {key,value} of [...incoming.index].sort((a,b)=>a.key-b.key)) {
    signal?.throwIfAborted();
    const file = source.get(key);
    const match = existing.get(JSON.stringify([value.caseId,value.createdAt]));
    if (match != null) {
      // A repeated transfer may reuse a previously imported issue. Never
      // overwrite its immutable office bytes or merge a conflicting issue.
      const prior = saved.get(match);
      let matches=prior?.integrity && file?.integrity &&
        JSON.stringify(prior.integrity) === JSON.stringify(file.integrity);
      if (prior && file && !prior.integrity && !file.integrity) {
        // Before sealed releases existed, compare actual Word bytes, source
        // bodies and the snapshot. Never promote this to a verified issue.
        const old=await inspectRelease(prior,{signal});
        const next=await inspectRelease(file,{signal});
        matches=JSON.stringify(old)===JSON.stringify(next);
      }
      check(matches,"Выпуск с тем же временем отличается от сохранённого. История не изменена.");
      remap.set(key,match);
      continue;
    }
    const id = Math.max(key,last+1);
    check(Number.isSafeInteger(id));
    last = id;
    remap.set(key,id);
    const attachments = {...file.attachments};
    for (const [group,rows] of Object.entries(attachments)) {
      if (!Array.isArray(rows)) continue;
      attachments[group] = rows.map(row=>{
        if (!row.dataRef) return row;
        const versionId=remap.get(row.dataRef.versionId);
        check(versionId && versionId<id);
        return {...row,dataRef:{...row.dataRef,versionId}};
      });
    }
    index.push({key:id,value:{...value,id}});
    files.push({key:id,value:file.attachments ? {...file,attachments} : file});
  }
  return {index,files};
}

export async function mergeSignerTransfer(prior, incoming, plan, ordinary=[], signal) {
  const {cases,caseId,action}=plan;
  const next = cases.find(item=>item.id===caseId);
  check(next);
  const local = {...prior.local,[CASES]:JSON.stringify(cases),rosocenka_active_case_id_v4:caseId,
    rosocenka_initialized_v2:"1",rosocenka_nav_state_v1:JSON.stringify({view:"case",caseId,tab:"object"})};
  const databases = {...prior.databases};
  // A copy is a new case, not the original set of signed releases. WB clears
  // an external signer; do not import any originals belonging to that person.
  if (action!=="copied") databases.versions=await mergeVersions(databases.versions,incoming.versions,signal);
  const needed=collectSignerLinks({cases:[next],releases:action==="copied"?[]:incoming.versions.files});
  const currentRows=prior.databases.attachments.attachments;
  const rows=new Map(currentRows.filter(({value})=>!ordinary.length || value.caseId!==caseId)
    .map(row=>[row.key,row]));
  for (const entry of incoming.attachments.attachments) {
    if (!needed.has(entry.value.sha256)) continue;
    const present = rows.get(entry.key);
    check(!present || isSignerRow(present.value));
    rows.set(entry.key,entry);
    needed.delete(entry.value.sha256);
  }
  check(needed.size===0);
  for (const row of ordinary) {
    check(!rows.has(row.id) && row.caseId===caseId);
    rows.set(row.id,{key:row.id,value:row});
  }
  databases.attachments={attachments:[...rows.values()].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0)};
  return {local,databases};
}

export async function restoreSignerTransfer(payload,plan,options={}) {
  const {expectedCases,expectedAttachments,isCurrent,signal=new AbortController().signal,onProgress=()=>{},finalizing}=options;
  const checked=()=>{ signal?.throwIfAborted(); check(isCurrent?.(),CHANGED); };
  checked();
  const incoming = await inspectSignerTransfer(payload,{signal,onProgress});
  const ordinary = payload.attachments?.length
    ? await prepareCaseAttachmentRows(plan.caseId,await H4(payload.attachments,{signal,onProgress}),{signal,onProgress}) : [];
  const [{readWorkspaceSnapshot,activateWorkspaceSnapshot},{sameWorkspaceSnapshot,recoveryFingerprint}]=
    await Promise.all([import("./workspace-databases.js"),import("./workspace-package.js")]);
  checked();
  const prior=await readWorkspaceSnapshot({signal,onProgress});
  checked();
  check(da(expectedCases,prior.local[CASES]),CHANGED);
  if (ordinary.length && plan.action!=="copied") {
    const current=prior.databases.attachments.attachments.filter(row=>row.value.caseId===plan.caseId).map(row=>row.value);
    if (expectedAttachments) Qo(current,expectedAttachments);
  }
  const next=await mergeSignerTransfer(prior,incoming,plan,ordinary,signal);
  await recoveryFingerprint(next,{signal});
  checked();
  // Copy-on-write the combined snapshot in a new generation. A quota failure,
  // cancellation, stale workspace or failed read-back leaves the old pointer.
  await activateWorkspaceSnapshot(next,{
    signal,onProgress,
    checkCurrent:async saved=>{ checked();return sameWorkspaceSnapshot(prior,saved,{signal}); },
    verify:async saved=>{
      const ok=await sameWorkspaceSnapshot(next,saved,{signal});
      checked();
      if (ok) finalizing?.();
      return ok;
    }
  });
  return {reload:true,count:ordinary.length + (plan.action==="copied"?
    plan.cases.find(item=>item.id===plan.caseId).objectData.signerSnapshot?.documents?.length || 0 :
    incoming.attachments.attachments.length)};
}
