import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { register } from "node:module";
import { sU } from "../src/night/storage.js";
import { diagnoseWorkspaceLinks, ORDER_KEY } from "../src/night/workspace-pilot.js";

register("data:text/javascript," + encodeURIComponent(
  'export function load(url, ctx, next){ if(url.endsWith("?url") || url.endsWith(".css")) return {format:"module", source:"export default "+JSON.stringify(url),shortCircuit:true}; return next(url,ctx) }'
));
const { readLegacyWorkspaceInput, legacyWorkspaceInput } = await import("../src/night/workspace-legacy.js");
const { compareWorkspaces, recoveryFingerprint } = await import("../src/night/workspace-package.js");
const { stageLegacyListingBackup, listingRepository } = await import("../src/night/listing-repository.js");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const written = data => new File([JSON.stringify(data)],"старый.json",{type:"application/json"});
const kept = { id:"case-e-old", number:"У-77", orderId:"order-e-1", objectData:{area:42}, analogs:[] };
function syntheticSnapshot() {
  const local = {
    rosocenka_cases_v4:JSON.stringify([kept]),
    rosocenka_active_case_id_v4:kept.id,
    rosocenka_initialized_v2:"1",
    rosocenka_nav_state_v1:JSON.stringify({view:"case",caseId:kept.id,tab:"object"}),
    rosocenka_periodic_refs_v1:JSON.stringify({macroPeriod:"Исходный",cityOverviews:{Тольятти:"Старый обзор"}}),
    [ORDER_KEY]:JSON.stringify({version:1,orders:[{id:kept.orderId,caseId:kept.id,revision:1,events:[]}],tasks:[],alerts:[],preferences:{}})
  };
  const databases = Object.fromEntries(Object.entries(sU).map(([db,tables]) =>
    [db,Object.fromEntries(tables.map(table=>[table,[]]))]));
  const bytes = Buffer.from("Синтетический архив, не документ клиента");
  databases.attachments.attachments = ["photo","map","document"].map(kind=>({key:kind,value:{
    id:kind,caseId:kept.id,kind,name:kind,blob:new Blob([bytes]),sha256:sha(bytes),size:bytes.length
  }}));
  return {local,databases};
}

test("старый JSON: сверка и конфликты без записи, сохранение локальных файлов и повтор",async()=>{
  const current = syntheticSnapshot();
  const prior = await recoveryFingerprint(current);
  const old = {
    app:"rosocenka",cases:[{...kept,objectData:{area:39.5}}],
    periodicRefs:{macroPeriod:"Из JSON",cityOverviews:{Самара:"Учебный обзор"}},
    exportedAt:"2026-07-12T10:00:00.000Z"
  };
  const file = written(old);
  assert.equal(await legacyWorkspaceInput(file),true);
  assert.equal(await legacyWorkspaceInput(new File([Buffer.from([80,75,3,4])],"archive.zip")),false);
  const next = await readLegacyWorkspaceInput(file,current);
  assert.equal(next.format,"legacy-json");
  assert.equal(next.sha256,sha(new Uint8Array(await file.arrayBuffer())));
  assert.equal(next.size,file.size);
  assert.equal(next.createdAt,old.exportedAt);
  assert.equal(next.categories.find(r=>r.key==="attachments").count,3);
  assert.equal(next.warnings.length,2);
  assert.match(next.warnings[0],/не переносит файлы/);
  assert.match(next.warnings[1],/нет базы объявлений/);
  const changes = (await compareWorkspaces(current,next.snapshot)).changes;
  assert.equal(changes.find(r=>r.key==="cases").conflicts,1);
  assert.equal(changes.find(r=>r.key==="attachments").unchanged,3);
  assert.deepEqual(JSON.parse(next.snapshot.local.rosocenka_periodic_refs_v1),{
    macroPeriod:"Из JSON",cityOverviews:{Тольятти:"Старый обзор",Самара:"Учебный обзор"}
  });
  assert.equal((await recoveryFingerprint(current)).sha256,prior.sha256);
  const repeated = await readLegacyWorkspaceInput(file,next.snapshot);
  assert.equal((await compareWorkspaces(next.snapshot,repeated.snapshot)).canActivate,false);
});

test("старый JSON: потерянные связи видны, исходный реестр сохранён, пустой реестр допустим",async()=>{
  const current=syntheticSnapshot();
  const result=await readLegacyWorkspaceInput(written({app:"rusocenka",version:1,cases:[]}),current);
  assert.equal(result.snapshot.local.rosocenka_cases_v4,"[]");
  assert.equal(result.snapshot.local.rosocenka_active_case_id_v4,undefined);
  assert.deepEqual(JSON.parse(result.snapshot.local.rosocenka_nav_state_v1),{view:"cabinet",caseId:null});
  assert.ok(result.warnings.includes("Заказы без связанного дела: 1."));
  assert.ok(result.warnings.includes("Вложения без связанного дела: 3."));
  assert.match(current.local.rosocenka_cases_v4,/case-e-old/);
  const reciprocal=syntheticSnapshot();
  reciprocal.local.rosocenka_cases_v4=JSON.stringify([{...kept,orderId:null}]);
  assert.deepEqual(diagnoseWorkspaceLinks(reciprocal),["Связи заказа и дела не совпадают: 1."]);
});

test("старый JSON: неверные данные, опись библиотеки и отмена отклоняются до переключения",async()=>{
  const current=syntheticSnapshot();
  await assert.rejects(readLegacyWorkspaceInput(written({app:"rusocenka",cases:[kept,kept]}),current),/повторяется идентификатор/);
  await assert.rejects(readLegacyWorkspaceInput(written({app:"rusocenka",cases:[kept],activity:{}}),current),/повреждены профиль/);
  await assert.rejects(readLegacyWorkspaceInput(written({app:"rusocenka",cases:[kept],listingLibrary:{}}),current),/копию базы аналогов/);
  const invalid=new File(['{"app":"rusocenka","cases":[],"prototype":23}'],"старый.json");
  await assert.rejects(readLegacyWorkspaceInput(invalid,current),/не удалось прочитать старый JSON/i);
  const alreadyAborted=AbortSignal.abort(new DOMException("Отмена","AbortError"));
  await assert.rejects(readLegacyWorkspaceInput(written({app:"rusocenka",cases:[kept]}),current,{signal:alreadyAborted}),{name:"AbortError"});
  assert.equal(current.databases.attachments.attachments.length,3);
});

test("стадия базы из JSON: сверка SHA-256, добавление маркеров без удаления и повтор",async()=>{
  // The format version is published by the existing isolated repository.
  const { Z3: version } = await import("../src/night/storage.js");
  assert.ok(listingRepository);
  const current=syntheticSnapshot().databases.listings;
  const archive={app:"rusocenka-listings",version,exportedAt:"2026-12-01T10:00:00.000Z",listings:[],usages:[],removed:["a1b2c3d4e5f67890"]};
  const verified={...archive,sha256:sha(JSON.stringify(archive))};
  const staged=await stageLegacyListingBackup(current,verified);
  assert.deepEqual(staged.tables.removed,[{key:archive.removed[0],value:true}]);
  assert.equal(staged.tables.meta.at(-1).key,"revision");
  assert.deepEqual(current.removed,[]);
  assert.equal((await stageLegacyListingBackup(staged.tables,verified)).tables,staged.tables);
  await assert.rejects(stageLegacyListingBackup(current,{...verified,removed:[]}),/контрольная сумма/i);
});
