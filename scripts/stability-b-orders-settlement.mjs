// Observable order-form handoff, independently of the address assertion.
// Run on either side of the fix against the local production preview.
import assert from 'node:assert/strict';
import {withLocalBrowser} from './next-e-browser.mjs';
if (process.argv[3]) process.env.QA_DIR=process.argv[3];

const actor='emp_lyuda', corrected='Тольятти, улица Тестовая, дом 7';
const text=['ID сделки: 5521','Номер заказа: B-CRM-5521',
 'Адрес: Тольятти, улица Ошибочная, дом 8','Адрес объекта: '+corrected,
 'Заказчик: Синтетический клиент','Площадь объекта: 48','Этаж / этажность: 4/9',
 'Срок: 01.01.2027 09:00 МСК','Комментарий к сделке: Из карточки',
 'Цель оценки: Рыночная стоимость','Ответственный: Иванова Анна','Телефон: 12345','Битрикс24'].join('\n');
await withLocalBrowser('stability-b-orders-settlement',async({url,proof,sandbox,evidence})=>{
  const page=await sandbox();
  await page.context().addInitScript(({origin,actor})=>{
    if(location.origin!==origin||localStorage.getItem('rosocenka_initialized_v2'))return;
    localStorage.setItem('rosocenka_initialized_v2','1');
    localStorage.setItem('rosocenka_cases_v4','[]');
    localStorage.setItem('rosocenka_profile_v1',JSON.stringify({role:'appraiser',employeeId:actor}));
  },{origin:new URL(url).origin,actor});
  await page.goto(url);
  proof.build=await page.locator('meta[name=rusocenka-build]').getAttribute('content');
  proof.tests=[];
  const mismatches=[];
  function check(name,observed,expected){
    const row={name,observed,expected,pass:true};proof.tests.push(row);
    try {assert.deepEqual(observed,expected);} catch(error){row.pass=false;mismatches.push(error);}
    console.log(row.pass?'PASS':'FAIL', name, JSON.stringify(observed));
  }
  await page.locator('#app-sidebar [data-nav=orders] .nav-icon').click();
  const action=key=>page.locator('.or-hub [data-order-action='+key+']').first();
  const form=page.locator('form[data-order-form=save]');
  const addr=form.locator('[name=address]');
  const modal=page.locator('dialog.imp-dialog[open]');
  const inside=key=>modal.locator('[data-field='+key+']');
  const paste=async input=>{
    await action('paste').click();
    await modal.locator('[name=dealText]').fill(input);
    await inside('address').locator('[data-pick]').waitFor();
  };
  await action('create').click();
  await addr.fill('Черновик, не переносить до подтверждения');
  await paste(text);
  await modal.getByRole('button',{name:'Отмена',exact:true}).click();
  await modal.waitFor({state:'detached'});
  check('Отмена: исходный адрес и запись без изменений',[await addr.inputValue(),await page.evaluate(()=>localStorage.getItem('rusocenka_orders_v1'))],['Черновик, не переносить до подтверждения',null]);
  await paste(text);
  await page.keyboard.press('Escape');
  await modal.waitFor({state:'detached'});
  check('Escape: исходный адрес и запись без изменений',[await addr.inputValue(),await page.evaluate(()=>localStorage.getItem('rusocenka_orders_v1'))],['Черновик, не переносить до подтверждения',null]);

  await paste(text+'\nID сделки: 9999\nНомер заказа: B-CRM-9999');
  await modal.getByText('В тексте разные номера или ID сделок. Вставьте одну карточку Битрикс24.').waitFor();
  check('Две карточки: перенос блокируется',[await modal.getByRole('button',{name:'Перенести поля'}).isDisabled(),await addr.inputValue()],[true,'Черновик, не переносить до подтверждения']);
  await modal.getByRole('button',{name:'Отмена',exact:true}).click();
  await modal.waitFor({state:'detached'});
  await addr.fill('');
  await paste(text);
  await inside('address').locator('[data-pick]').selectOption({label:corrected+' · Адрес объекта'});
  const selected=inside('address').locator('[name=address]');
  check('Переносится выбранный, а не первый спорный адрес',await selected.inputValue(),corrected);
  // No fake delays or postponed events: observe user-facing task boundaries
  // around the actual submit, close event and two naturally scheduled callbacks.
  await page.evaluate(()=>{
    const dialog=document.querySelector('dialog.imp-dialog[open]');
    const initial=document.querySelector('form[data-order-form=save]');
    const root=initial.closest('[aria-busy="true"]');
    const events=window.__ordersSettlement=[];
    let submitted=false, clock;
    const record=step=>{
      if(!submitted)return;
      const current=document.querySelector('form[data-order-form=save]');
      const address=current?.elements.namedItem('address');
      events.push({step,ms:Math.round((performance.now()-clock)*100)/100,open:dialog.open,
        original:current===initial,connected:initial.isConnected,address:address?.value ?? null,
        interactive:!dialog.open && !!address && !address.disabled && !address.closest('[inert]'),
        busy:root?.getAttribute('aria-busy')==='true',active:document.activeElement?.dataset?.orderAction||document.activeElement?.tagName});
    };
    dialog.addEventListener('submit',()=>{
      submitted=true;clock=performance.now();record('submit');
      setTimeout(()=>record('timer'),0);
      requestAnimationFrame(()=>record('frame'));
    },{capture:true,once:true});
    dialog.addEventListener('close',()=>record('close event'),{capture:true,once:true});
    const observer=new MutationObserver(records=>{
      if(records.some(x=>x.target===dialog))record('open toggled');
      if(records.some(x=>x.target===root))record('order panel replaced');
    });
    observer.observe(dialog,{attributes:true,attributeFilter:['open']});
    observer.observe(root,{childList:true});
  });
  await modal.getByRole('button',{name:'Перенести поля'}).click();
  proof.addressAtStandardCheck=await addr.inputValue();
  await page.waitForFunction(()=>['timer','frame','close event','order panel replaced'].every(label=>window.__ordersSettlement.some(e=>e.step===label)));
  proof.events=await page.evaluate(()=>window.__ordersSettlement);
  check('К первому следующему действию и при событии close старая форма не доступна',
    proof.events.filter(e=>['close event','timer','frame'].includes(e.step)&&!e.open&&e.original&&e.interactive).map(e=>e.step),[]);
  check('После подтверждения загружена другая форма с ожидаемым адресом и без записи заказа',
    [await addr.inputValue(),await page.evaluate(()=>localStorage.getItem('rusocenka_orders_v1')),proof.events.at(-1)?.connected],[corrected,null,false]);
  await evidence(page,'23-order-settlement');
  if(mismatches.length)throw mismatches[0];
});
