// Historical JSON can lack properties, rather than carry explicitly empty strings.
import assert from 'node:assert/strict';
import {withLocalBrowser} from './next-e-browser.mjs';
import {createNewCase} from '../src/night/cases.js';
await withLocalBrowser('stability-b-legacy-fields',async({url,proof,sandbox,evidence})=>{
  const tests=proof.tests=[];
  const check=(name,observed,expected)=>{
    try {assert.deepEqual(observed,expected);tests.push({name,pass:true,observed});}
    catch {tests.push({name,pass:false,observed,expected});}
    console.log(tests.at(-1).pass?'PASS':'FAIL',name,JSON.stringify(observed));
  };
  const clean=['inspectionAccess','bathroom','encumbrances','furniture','balcony','condition',
    'finish','wallMaterial','housingClass','gasSupply','sportsGround','playground','basisDoc','purpose','clientAddress','parking','entranceSecurity','stopDistance','envDesc'];
  for (const [kind,missing] of [['отсутствуют',undefined],['равны null',null],['пустые','']]) {
    const p=await sandbox();
    await p.clock.setFixedTime(new Date('2026-12-29T11:00:00Z'));
    const record=createNewCase({id:'case_legacy_b',number:'Д-055',address:'г. Тольятти, ул. Синтетическая, 55',
      client:'Синтетический клиент',area:50.5,assignedTo:'emp_lyuda',valuationDate:'2026-12-29',analogs:[]});
    for(const key of clean)record.objectData[key]=missing;
    record.objectData.infra=missing===undefined ? {} : {bank:false};
    if(missing===undefined)for(const key of clean)delete record.objectData[key];
    await p.addInitScript(({origin,record})=>{
      if(location.origin!==origin||localStorage.getItem('rosocenka_initialized_v2')) return;
      localStorage.setItem('rosocenka_initialized_v2','1');
      localStorage.setItem('rosocenka_cases_v4',JSON.stringify([record]));
      localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:'emp_lyuda'}));
    },{origin:new URL(url).origin,record});
    const form=p.locator('#form-case-object');
    const shown=()=>form.evaluate((f,keys)=>Object.fromEntries([...keys.map(k=>[k,f.elements.namedItem(k).value]),...Array.from(f.querySelectorAll('[name^=infra_]:checked'),i=>[i.name,true])].filter(([,v])=>v)),clean);
    const saved=()=>p.evaluate(keys=>{
      const data=JSON.parse(localStorage.getItem('rosocenka_cases_v4'))[0].objectData;
      return [data.area,Object.fromEntries([...keys.map(k=>[k,data[k]]),...Object.entries(data.infra||{}).map(([k,v])=>['infra_'+k,v])].filter(([,v])=>v))];
    },clean);
    const save=async()=>{
      await p.locator('#btn-save-obj').click();
      await p.locator('#btn-save-obj[aria-busy=true]').waitFor({state:'detached'});
      await p.reload({waitUntil:'domcontentloaded'});await form.waitFor();
    };
    await p.goto(url+'?view=case&case='+encodeURIComponent(record.id),{waitUntil:'domcontentloaded'});await form.waitFor();
    check('Старое дело: поля '+kind+', форма не выдаёт их за заполненные',await shown(),{});
    if(missing===undefined){
      await form.locator('[name=inspectionAccess]').scrollIntoViewIfNeeded();
      await evidence(p,'16-legacy-empty');
    }
    await form.locator('[name=area]').fill('53.25');await save();
    check('При сохранении площади поля '+kind+' и остаются незаполненными после reload',
      [await saved(),await shown()],[[53.25,{}],{}]);
    if(missing===''){
      const explicit={encumbrances:'Синтетический договор, п. 2',inspectionAccess:'no_access',bathroom:'Совмещённый'};
      for(const [key,value] of Object.entries(explicit)){
        const control=form.locator('[name='+key+']');
        if(key==='encumbrances')await control.fill(value);
        else await control.selectOption(value);
      }
      await save();
      check('Явно указанные данные сохранены и видны после reload',[await saved(),await shown()],[[53.25,explicit],explicit]);
    }
    await p.context().close();
  }
  assert.equal(tests.filter(t=>!t.pass).length,0);
});
