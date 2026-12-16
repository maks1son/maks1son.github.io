// Optional action inventory, for disposable local, synthetic tests only.
// Use in a SEPARATE pass, never for a speed run. No input values, captions,
// files, case IDs, screenshots or URLs are collected. A recorded event is
// NOT an assertion that the action worked or survived reload.
const fs=require('node:fs'),path=require('node:path');
const local=process.env.STABILITY_OBSERVE_DIR;
if (!local||!path.isAbsolute(local))throw Error('Use an absolute local observation directory');
const provider=require(process.env.STABILITY_PLAYWRIGHT_PATH||'playwright');
const source=path.basename(process.argv[1]);
const rows=new Map();
function installed(){
 if(!['127.0.0.1','localhost','[::1]'].includes(location.hostname))return;
 const actions=/^data-(?:[a-z-]+-)?(?:action|setting|mode|nav|tab|role-switch|diag-target|filter|subview|status|form|period|chart-view|scope)$/;
 const safe=/^[A-Za-z][A-Za-z0-9_-]{0,62}$/;
 const fixedName=name=>safe.test(name||'')&&!/[0-9a-f]{12,}/i.test(name);
 const once=new Set();
 function send(target,kind){
  const node=target.closest('button,input,textarea,select,form,summary,a,[role=button],[data-card-open-case],[data-nav]');
  if(!node)return;
  const keys=[];
  if(fixedName(node.id))keys.push('#'+node.id);
  if(['SELECT','INPUT','TEXTAREA'].includes(node.tagName)&&fixedName(node.name))keys.push('name='+node.name);
  for(const field of node.getAttributeNames()){
   if(!field.startsWith('data-')||field.length>55||!fixedName(field))continue;
   const val=node.getAttribute(field);
   if(actions.test(field))keys.push(field+(fixedName(val)||field==='data-filter'&&['Готов','Черновик','В работе'].includes(val)?'='+val:''));
   else if(field==='data-ctrl-emp')keys.push('data-ctrl-emp');
   else if(field==='data-rte-group')keys.push('data-rte-group');
   else if(val===''||field==='data-card-open-case')keys.push(field);
  }
  if(node.type==='submit'&&fixedName(node.form?.id))keys.push('#'+node.form.id+' submit');
  if(node.tagName==='SUMMARY'){
    const parent=node.parentElement;
    if(fixedName(parent.dataset.orSection))keys.push('data-or-section='+parent.dataset.orSection);
    if(fixedName(parent.classList[0])) keys.push('summary.'+parent.classList[0]);
    else if(parent.dataset.orSection) keys.push('summary.order-'+parent.dataset.orSection);
  }
  if(!keys.length) return;
  const view=document.querySelector('[data-view-pane]')?.dataset.viewPane||'start';
  const record=JSON.stringify([fixedName(view)?view:'other',kind,keys]);
  if(once.has(record)) return;
  once.add(record);
  window.__recordStabilityControl(record).catch(()=>{});
 }
 for(const kind of ['click','change','submit','input']) document.addEventListener(kind,e=>{
   if(e.target instanceof Element)send(e.target,kind+(e.isTrusted?'':'-script'));
 },true);
}
const launcher=async options=>{
 const browser=await provider.chromium.launch(options);
 const newContext=browser.newContext.bind(browser);
 browser.newContext=async opts=>{
  const ctx=await newContext(opts);
  await ctx.exposeBinding('__recordStabilityControl',({page},data)=>{
   if(!/^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\]):\d+\//.test(page.url())||typeof data!=='string'||data.length>1200)return;
   const [route,kind,keys]=JSON.parse(data);
   for(const selector of keys){
    const row={source,route,kind,selector};
    rows.set(JSON.stringify(row),row);
   }
  });
  await ctx.addInitScript(installed);
  return ctx;
 };
 return browser;
};
const mod=Object.create(provider);
Object.defineProperty(mod,'chromium',{value:{launch:launcher}});
module.exports=mod;
process.on('exit',()=>{
 fs.mkdirSync(local,{recursive:true});
 // Each script has one normal process exit, possibly several browser instances.
 fs.writeFileSync(path.join(local,source+'.json'),JSON.stringify([...rows.values()],null,2)+'\n');
});
