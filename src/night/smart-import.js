import {validateBatch, MAX_BATCH_BYTES, fitsWire, isWireId} from '../../extensions/smart/protocol.js';

export const smartPanel = `
<section class="imp-drop smart-search" aria-label="Сбор предложений">
  <div class="pilot-actions">
    <strong>Расширение для Chromium</strong>
    <a class="pilot-btn" href="./rusocenka-smart.zip" download>Скачать ZIP</a>
    <button class="pilot-btn" type="button" data-json>Из JSON</button>
    <input type="file" accept=".json,application/json" hidden>
  </div>
  <details><summary>Как подключить</summary>
    <ol><li>Распакуйте ZIP. Откройте chrome://extensions и включите режим разработчика.</li>
    <li>Нажмите «Загрузить распакованное расширение» и выберите папку с manifest.json.</li>
    <li>На вкладке РусОценки откройте расширение, нажмите «Привязать» и скопируйте ID.</li>
    <li>Вставьте ID ниже. Для разового поиска разрешите доступ к Волга-Инфо в расширении.
    Для готового пакета достаточно кнопки «Из JSON».</li></ol></details>
  <div class="pilot-actions">
    <input aria-label="ID расширения" placeholder="ID расширения" maxlength="32" autocomplete="off" spellcheck="false">
    <button class="pilot-btn is-primary" type="button" data-connect>Подключить</button>
    <button class="pilot-btn" type="button" data-run hidden>Найти на Волга-Инфо</button>
    <button class="pilot-btn" type="button" data-stop hidden>Остановить</button>
    <button class="pilot-btn" type="button" data-take hidden></button>
  </div>
  <small>Волга-Инфо · Тольятти · 2 комнаты · до 10 объявлений за поиск. Данные дела остаются в приложении.</small>
  <output aria-live="polite"></output>
</section>`;

export function mountSmart(panel, processor, active) {
  const get = selector=>panel.querySelector(selector);
  const input=get('[aria-label="ID расширения"]'),file=get('[type=file]'),note=get('output');
  const connect=get('[data-connect]'),run=get('[data-run]'),stop=get('[data-stop]'),take=get('[data-take]');
  let id='',packet,job,timer,busy=false;
  const alive=()=>active() && panel.isConnected;
  const say=text=>{note.textContent=text;};
  async function perform(task) {
    if (busy || !alive()) return;
    busy=true;
    const controls=panel.querySelectorAll('button,input');
    controls.forEach(el=>el.disabled=true);
    try { await task(); }
    catch(error) { say(error.message || 'Не удалось получить пакет.'); }
    finally {busy=false;controls.forEach(el=>el.disabled=false);}
  }
  async function send(type,extra={}) {
    if (!/^[a-p]{32}$/.test(id)) throw Error('Введите ID из 32 букв, скопированный из расширения.');
    if (!globalThis.chrome?.runtime?.sendMessage) throw Error('Расширение недоступно. Проверьте установку или загрузите JSON.');
    let reply;
    try { reply=await chrome.runtime.sendMessage(id,{version:1,type,...extra}); }
    catch { throw Error('Нет связи. Проверьте ID и привязку на этой вкладке или загрузите JSON.'); }
    if (!alive()) return;
    if (!fitsWire(reply) || reply?.version!==1 || !reply.ok || !Array.isArray(reply.jobs))
      throw Error(reply?.error || 'Расширение не подтвердило запрос.');
    packet=reply.pending?.[0];
    job=reply.jobs.find(row=>row.state==='running');
    connect.textContent='Обновить';
    run.hidden=!reply.volgaAllowed || !!job;
    stop.hidden=!job;
    take.hidden=!packet;
    if (packet) take.textContent='В очередь · '+validateBatch(packet.batch).items.length;
    clearTimeout(timer);
    if (job) {
      say('Идёт сбор · найдено '+job.unique);
      timer=setTimeout(()=>{if(alive()) perform(()=>send('status'));},2000);
    } else say(packet?'Получены объявления. Перенесите их в очередь для проверки.':
      reply.jobs.at(-1)?.message || (reply.volgaAllowed?'Можно запустить поиск.':'Подключено. Разрешите поиск в расширении или соберите объявления и нажмите «Обновить».'));
  }
  async function receive(raw,deliveryId) {
    const batch=validateBatch(raw);
    const entries=batch.items.map(item=>({
      kind:'text',name:item.source+' · '+item.capturedAt.slice(0,10),
      text:[...new Set([item.title,...item.blocks.filter(b=>b.kind!=='title'||!item.title).map(b=>b.text),item.url].filter(Boolean))].join('\n')
    }));
    const warnings=[...new Set(batch.items.flatMap(item=>item.warnings||[]))];
    if (!alive() || !await processor.add(entries) || !alive()) return;
    if (deliveryId) await send('ack',{deliveryId,batchId:batch.batchId});
    say('Передано в очередь: '+entries.length+'. Проверьте значения ниже перед добавлением в базу. '+warnings.join(' '));
  }
  input.oninput=()=>{
    clearTimeout(timer);id='';packet=job=null;
    take.hidden=run.hidden=stop.hidden=true;connect.textContent='Подключить';say('');
  };
  connect.onclick=()=>perform(()=>{id=input.value.trim();return send('status');});
  run.onclick=()=>perform(()=>send('start',{batchId:crypto.randomUUID(),criteria:{source:'volgainfo',rooms:2}}));
  stop.onclick=()=>perform(()=>send('cancel',{batchId:job.batchId}));
  take.onclick=()=>perform(()=>{
    if (!isWireId(packet.deliveryId)) throw Error('Проверьте пакет расширения.');
    return receive(packet.batch,packet.deliveryId);
  });
  get('[data-json]').onclick=()=>file.click();
  file.onchange=()=>perform(async()=>{
    const chosen=file.files[0];file.value='';
    if(!chosen)return;
    if(chosen.size>MAX_BATCH_BYTES) throw Error('Пакет больше 256 КБ. Разделите его в расширении.');
    let raw;
    try {raw=JSON.parse(await chosen.text());} catch {throw Error('Выберите JSON из расширения РусОценки.');}
    await receive(raw);
  });
}
