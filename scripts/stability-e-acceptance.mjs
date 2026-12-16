// Run from the project root after npm run build. Input from the supplied production
// preview only; no customer workspace, corporate server, extension or API access.
// Usage: node scripts/stability-e-acceptance.mjs OUTPUT [PREVIOUS_OUTPUT]
import { spawn } from "node:child_process";
import { mkdir,readFile,writeFile } from "node:fs/promises";
import { resolve,join } from "node:path";
import { preview } from "vite";
import assert from "node:assert/strict";
if(!process.argv[2])throw Error("Choose a NEW evidence directory (first argument)");
const destination=resolve(process.argv[2]);
const previous=process.argv[3]&&resolve(process.argv[3]);
await mkdir(destination,{recursive:false});
const dir=name=>join(destination,name);
const urlPort=Number(process.env.STABILITY_E_PORT||58505);
const cache=name=>previous?["--reuse",join(previous,name)]:[];
async function run(command,args,name="") {
  const options={stdio:"inherit",env:{...process.env,QA_DIR:dir(name)}};
  console.log(">>>",args[0],name);
  await new Promise((ok,fail)=>{
    const task=spawn(command,args,options);
    task.on("error",fail);
    task.on("close",(status,signal)=>{
      if(status!==0)fail(Error(args[0]+" failed: "+(signal||status)));
      else ok();
    });
  });
}
const python=(script,...more)=>run(process.env.PYTHON||"python3",["scripts/stability-e-"+script+".py",...more]);
await python("reference");
await python("halfway");
const web=await preview({preview:{host:"127.0.0.1",port:urlPort,strictPort:true}});
try {
  const url="http://127.0.0.1:"+urlPort+"/";
  const node=(script,phase)=>run(process.execPath,["scripts/stability-e-"+script+".mjs",url],phase);
  await node("browser","final");
  await node("photos","final");
  await node("file","fault-after");
  await node("signer","signer-after");
  await node("release-gate","release-gate");
  await node("halfway","half-after");
} finally {await web.close();}
await python("office",dir("final"),"--xml-only");
await python("halfway-office",dir("half-after"),"--ooxml-only");
await python("render",dir("final"),...cache("final"));
await python("office",dir("final"));
await python("render",dir("half-after"),"--halfway",...cache("half-after"));
await python("halfway-office",dir("half-after"));
const read=async file=>JSON.parse(await readFile(dir(file),"utf8"));
const main=await read("final/stability-e.json");
const small=await read("fault-after/stability-e-file.json");
const signer=await read("signer-after/stability-e-signer.json");
const gate=await read("release-gate/stability-e-release-gate.json");
const edge=await read("half-after/stability-e-halfway.json");
const office=await read("final/office-audit.json");
const cases=await read("half-after/boundary-audit.json");
const near=[main,small,signer,gate,edge,office,cases];
assert.ok(main.build && near.every(o=>o.build===main.build&&!o.failure));
assert.ok(main.roundTrips.length===2&&main.roundTrips.every(r=>!r.differences.length));
assert.ok(main.journeys.length===9&&edge.cases.length===21&&signer.cases.length===8&&signer.transfers.length===2);
assert.equal(gate.scenarios.length,5);
assert.deepEqual(gate.issues,[]);
assert.ok(!office.xmlOnly&&!cases.ooxmlOnly&&!cases.centresOnly&&!cases.nominalOnly);
const files=[...Object.values(office.office.files),...Object.values(cases.office.files)];
assert.equal(files.length,49);
const summary={build:main.build,browser:main.browser,editor:office.office.editor,
  signers:signer.cases.length,cases:main.journeys.length,boundaries:edge.cases.length,restores:main.roundTrips.length,
  releaseGate:gate.scenarios.length,totalChecks:office.checks+cases.checks,
  realConversions:files.filter(x=>!x.reused).length,
  matchingPrevious:files.filter(x=>x.reused).length};
await writeFile(dir("acceptance-e.json"),JSON.stringify(summary,null,2)+"\n");
console.log(summary);
