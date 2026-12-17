// Uses visible app controls and a fresh isolated Chromium context. Reads only rendered DOM.
import {createRequire} from 'node:module';import os from 'node:os';import path from 'node:path';import fs from 'node:fs/promises';import assert from 'node:assert/strict'
const [url='http://127.0.0.1:5836/',where='artifacts/final22-f',mode='all']=process.argv.slice(2)
assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname))
const out=path.resolve(where),fx=n=>path.join(out,'fixtures',n),dir=path.join(out,'ui-'+mode);await fs.mkdir(dir,{recursive:true})
const truth=JSON.parse(await fs.readFile(fx('truth.json'))),byFile={},checks=[],issues=[]
const record=(name,act,expected)=>{checks.push({name,actual:act,expected,pass:JSON.stringify(act)===JSON.stringify(expected)});assert.deepEqual(act,expected,name)}
const {chromium}=createRequire(import.meta.url)(path.join(os.homedir(),'Library/Application Support/BrowserTests/node_modules/playwright'))
const b=await chromium.launch({headless:true}); const pg=await b.newPage({viewport:{width:1450,height:950}})
pg.setDefaultTimeout(12000)
const el=s=>pg.locator(s),kb=s=>el('[data-kb="'+s+'"]'),cmd=s=>el('[data-c17-import="'+s+'"]'),cell=(r,c)=>el('[data-c17-r="'+r+'"][data-c17-c="'+c+'"]'),form=k=>el('#kb-form [name="'+k+'"]')
const image=name=>pg.screenshot({path:path.join(dir,name+'.png')})
async function open(){await pg.goto(url);await el('#c17-library').click();await kb('table').click();await el('.ct17-file').waitFor()}
async function upload(name){const event=pg.waitForEvent('filechooser');await el('.ct17-file').click();await(await event).setFiles(fx(name));if(await el('.ct17-confirm').isVisible())await cmd('proceed').click();await pg.waitForFunction(()=>document.querySelector('.ct17')?.getAttribute('aria-busy')!=='true'&&(!document.querySelector('.ct17-error')?.hidden||!document.querySelector('.ct17-work')?.hidden),undefined,{timeout:150000})}
async function grid(){return el('.ct17-work [data-c17-r]').evaluateAll(items=>{const rows=[];for(const i of items)(rows[+i.dataset.c17R]||=[])[+i.dataset.c17C]=i.value;return rows})}
async function saveResults(){await fs.writeFile(path.join(dir,'outcomes.json'),JSON.stringify({date:new Date().toISOString(),mode,checks,issues,byFile},null,2))}
async function step(key,fn){try{await fn()}catch(e){issues.push({key,error:e.message.slice(0,1200),alert:await el('[data-kb-error]').first().textContent({timeout:100}).catch(()=>''),url:pg.url()});await image('fail-'+key).catch(()=>{});console.log('FAIL',key,e.message.slice(0,180))}await saveResults()}
try{
 if(mode!=='images') {
   for(const ext of ['csv','tsv','txt','docx','xlsx'])await step(ext,async()=>{
     await open(); await upload('F-table.'+ext); const rows=await grid()
     record(ext+' exact raw projected cells',rows,truth.grid);record(ext+' unverified',await form('checked').isChecked(),false)
     await cell(1,1).click();await cmd('accept').click();record(ext+' B2 → signed percent',await form('value').inputValue(),'-6.25')
     await cell(1,2).click();await cmd('accept').click();record(ext+' C2 index without base',[await form('type').inputValue(),await form('subjectValue').inputValue(),await form('analogValue').inputValue(),await form('value').inputValue()],['index','108','',''])
     await cell(1,3).click();await cmd('accept').click();record(ext+' D2 coefficient',[await form('type').inputValue(),await form('value').inputValue()],['coefficient','0.94'])
     await cell(3,1).click();await cmd('accept').click();record(ext+' range',[await form('min').inputValue(),await form('max').inputValue(),await form('mean').inputValue()],['-9','-3',''])
     for(const [r,c] of [[3,2],[3,3]]){await cell(r,c).click();record(ext+' forbid '+r+':'+c,await cmd('accept').isEnabled(),false)}
     await cell(2,1).click();await cmd('accept').click();record(ext+' zero kept',await form('value').inputValue(),'0')
     if(ext==='xlsx'){await el('[data-c17-sheet]').selectOption('1');await cell(2,4).click();await el('[data-c17-range]').check();record('interval selected header group',await cmd('accept').isEnabled(),true);await cmd('accept').click();record('only right group',[await form('min').inputValue(),await form('max').inputValue()],['-7','-2']);await image('group-range')}
   })
   await step('invalid-file',async()=>{await open();await upload('F-table.csv');await cell(1,1).fill('-5,55%');await cell(1,1).press('Tab');await cell(1,1).click();await cmd('accept').click();await upload('F-corrupt.xlsx');record('corrupt replacement retains edited cell',await cell(1,1).inputValue(),'-5,55%');record('corrupt replacement retains original',await el('.ct17-file-name').textContent(),'F-table.csv');record('corrupt replacement retains transfer',await form('value').inputValue(),'-5.55');await image('retained-after-errors')})
   await step('store',async()=>{await open();await upload('F-table.csv');await cell(1,1).click();await cmd('accept').click()
     const info={publisher:'Лаборатория F',title:'Синтетическая таблица F',edition:'F-01',study:'Тест условий',method:'Сравнение наблюдений',publicationDate:'2024-05-11',territory:'Тольятти',page:'1',rightsNote:'Автор собственных синтетических данных',periodFrom:'2024-04-01',periodTo:'2024-04-30'}
     for(const [k,v] of Object.entries(info))await form(k).fill(v)
     await form('rights').selectOption('local');await form('checked').check();await kb('confirm').click();await pg.getByText(info.title,{exact:false}).last().waitFor()
     await pg.reload();await el('#c17-library').click();const card=el('.kb-card').filter({hasText:info.title}).first();await card.locator('[data-kb="view"]').click();record('v1 retains stored value',await el('.kb-description').innerText().then(t=>/-6,25|−6,25/.test(t)),true)
     await image('v1-after-reload'); await kb('edit').click();await form('edition').fill('F-02');await form('checked').check();await kb('confirm').click();await el('.kb-card').filter({hasText:'F-02'}).first().waitFor();await el('.kb-card').filter({hasText:'F-02'}).first().locator('[data-kb="view"]').click();await kb('archive').click();await el('select[name="set"]').waitFor()
     await el('select[name="set"]').selectOption('archive');const archived=el('.kb-card').filter({hasText:'F-02'}).first();await archived.locator('[data-kb="view"]').click();await kb('archive').click();await el('select[name="set"]').waitFor();await el('select[name="set"]').selectOption('current');record('restored v2 visible',await el('.kb-card').filter({hasText:'F-02'}).count(),1);await image('archive-restore')
     await el('input[name="query"]').fill('Синтетическая таблица F')
     const filtered=el('.kb-card');record('source search finds both versions',await filtered.count(),2)
     await filtered.nth(0).locator('[data-compare]').check();await filtered.nth(1).locator('[data-compare]').check();await kb('compare').click();await image('two-versions-compared');await kb('back').click();await kb('close').click()
     await pg.goto(url);await el('[data-case-row]').nth(1).locator('td').nth(2).click()
     await el('.case-tab-btn[data-tab="calculation"]:visible').first().click()
     await el('#c17-preview').click();await el('#c17-activate').click()
     await el('.case-tab-btn[data-tab="analogs"]:visible').first().click()
     await el('[data-f="cell"][data-fid="f01"]:visible').first().click()
     await el('[data-f="library"]:visible').last().click()
     await el('input[name="query"]').fill('Синтетическая таблица F')
     const fromCell=el('.kb-card').filter({hasText:'F-02'}).first()
     record('source available from calculation cell',await fromCell.locator('[data-kb="use"]').count(),1)
     await image('source-from-calculation');await fromCell.locator('[data-kb="use"]').click()
     await el('dialog.kb-shell[open]').waitFor({state:'hidden'});record('choosing source returns to the cell before explicit assignment',await el('dialog.kb-shell[open]').count(),0)
})
 }
 if(mode!=='office')for(const name of ['F-text.pdf','F-straight.png','F-scan.pdf','F-photo.jpg','F-rotate.jpg','F-crop.jpg','F-two.jpg']){
   await step(name,async()=>{await open();await upload(name);const rows=await grid(),header=await el('.ct17-work .ct17-tools small').first().textContent({timeout:500}).catch(()=>''),msg=await el('.ct17-error').textContent();byFile[name]={raw:rows,header,error:msg,notes:await el('[data-c17-notes]').inputValue({timeout:400}).catch(()=>''),original:await el('.ct17-file-name').textContent(),verified:await form('checked').isChecked()};record(name+' no automatic confirmation',byFile[name].verified,false);await saveResults();await image('original-'+name);
     if(!rows.length)throw Error('Empty proposal: '+msg)
     const projected=rows.map(a=>a.map(v=>String(v||'').replace(/[−–]/g,'-').trim()))
     const exact=truth.scan.map((r,i)=>r.map((v,j)=>({expected:v,actual:projected[i]?.[j]??null})));byFile[name].comparison=exact
     if(['F-text.pdf','F-straight.png','F-photo.jpg','F-rotate.jpg','F-scan.pdf'].includes(name)){assert.ok(rows.length>=4);await cell(1,1).click();await cmd('accept').click();record(name+' known value B2',await form('value').inputValue(),'-6.25')}
     if(name==='F-two.jpg'){const pick=el('[data-c17-sheet]');record('two distinct table regions detected',await pick.locator('option').count(),2);await pick.selectOption('1');record('second table raw cells',await grid(),truth.scan)}
     if(name==='F-photo.jpg'){const first=rows[1]?.[1]??'';await cell(1,1).fill('-6,25');await cell(1,1).press('Tab');await cell(1,1).click();await el('[data-c17-unit]').selectOption('%');await cmd('accept').click();record('photo manual reconciliation',await form('value').inputValue(),'-6.25');byFile[name].editDemonstration=first==='-6,25'?'controlled re-entry, not an OCR failure':'after manual check from synthetic original'}
   })
 }
}finally{await saveResults();await b.close()}
console.log('Checks:',checks.length,'failed:',checks.filter(r=>!r.pass).length,'route errors:',issues.length);if(issues.length)process.exitCode=1
