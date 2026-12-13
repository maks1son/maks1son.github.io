// Optional smoke test for the *unpacked* preview on macOS, with a temporary
// Chrome profile. Uses only Node's standard library. No real trackpad events.
// node scripts/map/v3-qa-mac.mjs "/path/to/unpacked-preview"
import {spawn,execFileSync} from "node:child_process";
import {createInterface} from "node:readline";
import {mkdtempSync,rmSync,statSync} from "node:fs";
import {join,resolve} from "node:path";
import {tmpdir,arch,platform} from "node:os";
import {once} from "node:events";
import {strict as assert} from "node:assert";
const cwd=resolve(process.argv[2]);
const launcher=join(cwd,"Открыть карту.command");
const chrome=process.env.BROWSER_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
assert.ok(statSync(launcher).mode & 0o111,"Launcher is not executable");
const profile=mkdtempSync(join(tmpdir(),"map-v3-qa-"));
const server=spawn(launcher,["--no-browser","--port","0"],{cwd,stdio:["ignore","pipe","inherit"]});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let browser,session;
const errors=[],unexpected=[],traffic=[];
const timeout=setTimeout(()=>{server.kill();browser?.kill();process.exitCode=2;},65000);
try {
  const lines=createInterface({input:server.stdout});
  const [line]=await once(lines,"line");
  const url=line.match(/http:\/\/127\.0\.0\.1:\d+\/\?view=map/)[0];
  const origin=new URL(url).origin;
  browser=spawn(chrome,[
    "--headless=new","--no-first-run","--no-default-browser-check","--disable-sync",
    "--disable-extensions","--disable-background-networking","--disable-component-update",
    "--window-size=1440,900","--user-data-dir="+profile,"--remote-debugging-pipe",
    ...(platform()==="linux"?["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"]:[]),
    "about:blank"
  ],{stdio:["ignore","ignore","ignore","pipe","pipe"]});
  let id=0,buffer="";
  const calls=new Map();
  browser.stdio[4].setEncoding("utf8").on("data",chunk=>{
    buffer+=chunk;
    for(let n; (n=buffer.indexOf("\0"))>=0;){
      const event=JSON.parse(buffer.slice(0,n)); buffer=buffer.slice(n+1);
      const cb=calls.get(event.id);
      if(cb){
        calls.delete(event.id);
        clearTimeout(cb.timer);
        if(event.error) cb.reject(Error(event.error.message));
        else cb.resolve(event.result);
      } else if(event.method==="Runtime.exceptionThrown") {
        errors.push(event.params.exceptionDetails.text);
      } else if(event.method==="Network.requestWillBeSent"){
        const {url,method}=event.params.request;
        if(!/^(blob:|data:|about:)/.test(url)) {
          if(!url.startsWith(origin+"/")||method!=="GET") unexpected.push(method);
          traffic.push(url);
        }
      }
    }
  });
  const call=(method,params={},sessionId=session)=>new Promise((resolve,reject)=>{
    const seq=++id;
    const timer=setTimeout(()=>reject(Error("Timed out: "+method)),15000);
    calls.set(seq,{resolve,reject,timer});
    browser.stdio[3].write(JSON.stringify({id:seq,method,params,sessionId})+"\0");
  });
  const info=await call("Browser.getVersion");
  const {targetId}=await call("Target.createTarget",{url:"about:blank"});
  session=(await call("Target.attachToTarget",{targetId,flatten:true})).sessionId;
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Network.enable");
  await call("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:2,mobile:false});
  await call("Page.addScriptToEvaluateOnNewDocument",{source:
    "window.moves=[];document.addEventListener('pm:moveend',e=>moves.push(e.detail),true);"+
    "window.trusted=0;document.addEventListener('pointermove',e=>{if(e.isTrusted)window.trusted++},true)"});
  const read=async expression=>{
    const v=await call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(v.exceptionDetails) throw Error(v.exceptionDetails.exception?.description||v.exceptionDetails.text);
    return v.result.value;
  };
  async function until(expression){
    const t=Date.now();
    while(Date.now()-t<14500){
      const v=await read(expression);
      if(v) return v;
      await sleep(45);
    }
    throw Error("Not ready: "+expression);
  }
  async function point(selector){
    const e=JSON.stringify(selector);
    return await until("(()=>{const b=document.querySelector("+e+")?.getBoundingClientRect();return b?.width&&{x:Math.floor(b.x+b.width/2),y:Math.floor(b.y+b.height/2)}})()");
  }
  const mouse=(type,p,down)=>call("Input.dispatchMouseEvent",{type,...p,button:"left",buttons:down?1:0,clickCount:1});
  async function pointer(selector,delta=0){
    const p=await point(selector);
    await mouse("mouseMoved",p,false);
    await mouse("mousePressed",p,true);
    if(delta){
      const x=p.x;
      for(let i=1;i<=12;i++){
        p.x=x+Math.round(delta*i/12);
        await mouse("mouseMoved",p,true);
      }
    }
    await mouse("mouseReleased",p,false);
  }
  const start=Date.now();
  await call("Page.navigate",{url});
  const first=await until("globalThis.moves?.at(-1)?.camera");
  const openMs=Date.now()-start;
  assert.ok(first.zoom>=12.5&&first.bearing===0&&first.pitch===0);
  const c="[data-pm-action=north]",t="[data-pm-action=toggle3d]";
  await mouse("mouseMoved",{x:900,y:450},false);
  await sleep(850);
  await pointer(".pm-search input");
  assert.ok(await read("document.activeElement.matches('.pm-search input')"),await read("document.activeElement.tagName"));
  await call("Input.insertText",{text:"Орджоникидзе 13"});
  const found=await until("document.querySelector('.pm-results button')?.innerText");
  assert.match(found,/Орджоникидзе.*13/);
  await pointer(".pm-results button");
  const base=await until("moves.at(-1)?.camera.zoom>=16 && moves.at(-1)");
  const frames=[base];
  for(const [selector,delta,bearing,pitch] of [[c,-127,-127,0],[t,0,-127,54],[c,-180,53,54],[c,-180,-127,54],[c,0,0,54],[t,0,0,0]]){
    const count=await read("moves.length");
    await pointer(selector,delta);
    const f=await until("moves.length>"+count+" && moves.at(-1)");
    assert.ok(Math.abs(f.camera.bearing-bearing)<1e-5,JSON.stringify(f.camera));
    assert.equal(f.camera.pitch,pitch);
    assert.ok(Math.abs(f.camera.zoom-base.camera.zoom)<=.01);
    frames.push(f);
  }
  const merc=p=>Math.asinh(Math.tan(p[1]*Math.PI/180));
  const maxDriftPx=Math.max(...frames.map(f=>Math.hypot((base.anchor[0]-f.anchor[0])*Math.PI/180,
    merc(f.anchor)-merc(base.anchor))*256*2**base.camera.zoom/(2*Math.PI)));
  assert.ok(maxDriftPx<=2);
  const trusted=await read("window.trusted");
  assert.ok(trusted>10);
  assert.deepEqual(errors,[]); assert.deepEqual(unexpected,[]);
  console.log(JSON.stringify({platform:platform(),arch:arch(),os:platform()==="darwin"?
    execFileSync("sw_vers",["-productVersion"],{encoding:"utf8"}).trim():null,
    chrome:info.product,openMs,first,found,frames:frames.map(f=>f.camera),maxDriftPx,
    trusted,errors,unexpected,geodata:traffic.filter(u=>u.endsWith(".bin")).length}));
} finally {
  clearTimeout(timeout);
  for(const child of [browser,server]) if(child&&child.exitCode===null){
    const exit=once(child,"exit"); child.kill("SIGTERM");
    await Promise.race([exit,sleep(1000)]);
    if(child.exitCode===null&&child.signalCode===null) child.kill("SIGKILL");
  }
  rmSync(profile,{recursive:true,force:true,maxRetries:3});
}
