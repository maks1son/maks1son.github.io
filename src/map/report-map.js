import { addAttachments, ATTACHMENT_LIMITS, listAttachments } from '../attachments.js';
import { cameraState, makeProjection, zoomAt } from './renderer-geometry.js';
import { createPrintPage, reportPoints, printCamera, checkBase, SHEET } from './report-map-page.js';
import { mapIcon } from './icons.js';
import { element } from './tools.js';
import './report-map.css';

const { width: W, height: H, plan: P } = SHEET;
const pad = n => String(n).padStart(2,'0');
const dateKey = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const clock = d => [d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join('');
const png = canvas => new Promise((resolve,reject) => {
  canvas.toBlob(blob => blob?.size > 64 && blob.type === 'image/png' ? resolve(blob) :
    reject(new Error('Не удалось создать PNG. Проверьте доступную память.')), 'image/png');
});

function control(label, action, icon) {
  const button = element('button',icon ? '' : label);
  button.type = 'button';
  if (icon) {
    button.setAttribute('aria-label', label);
    button.title = label;
    button.append(mapIcon(icon));
  }
  button.addEventListener('click',action);
  return button;
}

function numbers(points) {
  const n = points.map(item => '№' + (item.number ?? item));
  return n.length > 8 ? n.slice(0,8).join(', ') + ' и ещё ' + (n.length - 8) : n.join(', ');
}

function previewStatus(plan, missing) {
  const { symbols, outside, populated, crowded } = plan;
  if (!symbols.some(s => s.point.kind === 'subject')) return {error:'Объект вне кадра. Нажмите «Все точки» или «Объект».'};
  if (!populated) return {error:'На этом масштабе нет деталей плана. Немного отдалите карту.'};
  if (crowded.length) return {error:'Слишком много номеров в одной точке. Приблизьте план или оставьте только выбранные аналоги.'};
  const shown = symbols.length - 1;
  const lines = ['Объект отмечен. Аналоги: ' + shown + ' из ' + (shown+outside.length+missing.length) + '.'];
  if (outside.length) lines.push('За рамкой: '+ numbers(outside) + '.');
  if (missing.length) lines.push('Нет точного положения: '+numbers(missing)+'.');
  if (!shown && !outside.length && !missing.length) return {message:'На плане только объект оценки.'};
  return {message:lines.join(' ')};
}

function ui() {
  const dialog = element('dialog', '', 'pm-report');
  dialog.setAttribute('aria-labelledby','pm-report-title');
  const head = element('header');
  const title = element('h2','Карта для отчёта');
  title.id = 'pm-report-title';
  const subtitle = element('p','Тольятти · Раздел 8.2 · Чёрно-белый план');
  const line = element('div');
  line.append(title,subtitle);
  const close = control('Закрыть',()=>dialog.close(),'close');
  head.append(line,close);
  const inner = element('div','','pm-report-inner');
  const toolbar = element('div','','pm-report-controls');
  const canvas = element('canvas');
  canvas.setAttribute('aria-label','Печатный план объекта и аналогов. Стрелки сдвигают кадр, плюс и минус меняют масштаб.');
  canvas.setAttribute('role','img');
  canvas.tabIndex = 0;
  canvas.width = W; canvas.height = H;
  const extra = element('div','','pm-report-extra');
  const selected = element('input');
  selected.type='checkbox';
  const label = element('label');
  label.append(selected,document.createTextNode('Только аналоги в расчёте'));
  const how = element('p','Двигайте план мышью, пальцем или стрелками.');
  const status = element('p','Подготавливаем карту…','pm-report-status');
  status.setAttribute('role','status');
  status.setAttribute('aria-live','polite');
  status.id = 'pm-report-status';
  canvas.setAttribute('aria-describedby',status.id);
  extra.append(label,how);
  inner.append(toolbar,canvas,extra,status);
  const footer = element('footer');
  dialog.append(head,inner,footer);
  return { dialog, canvas, toolbar, close, selected, status, footer };
}

async function readyToPrint() {
  if (document.fonts) {
    const faces = ['480','560','720'].map(weight =>
      document.fonts.load(weight+' 16px "Golos Text Variable"','Объект оценки № 123 · Тольятти'));
    await Promise.all([...faces,document.fonts.ready]);
  }
}

// Изолированный кадр: панорамирование в предпросмотре не меняет ни камеру дела,
// ни таблицу, ни фильтры. Сохраняется ровно то полотно, которое видел оценщик.
export async function openReportMap({geo, caseId, points, subject, camera, onSaved, notify, mapBinding}) {
  if (!geo || !caseId || caseId !== subject?.caseId) return notify?.('Откройте дело с объектом в Тольятти.');
  if (document.querySelector('dialog.pm-report[open]')) return;
  let data;
  try { data = reportPoints(geo,subject,points); }
  catch (err) { return notify?.(err.message); }

  const {dialog,canvas,toolbar,close,selected,status,footer} = ui();
  const focus = document.activeElement;
  let page, frame, drawId, drag, printing = false, capacity = true, valid = false;
  const when = new Date();
  const date = dateKey(when).split('-').reverse().join('.');
  const filename = 'Тольятти-план-'+dateKey(when)+'-'+clock(when)+'.png';
  const update = text => { if (status.textContent !== text) status.textContent = text; };
  const cancel = control('Отмена',() => dialog.close());
  const download = control('Скачать PNG',()=>save(true));
  const insert = control('Добавить в отчёт',()=>save(false));
  insert.className = 'pm-report-add';
  footer.append(download,cancel,insert);
  const fit = control('Все точки',()=>preset('fit'));
  const here = control('Текущий вид',()=>preset('current'));
  const object = control('Объект',()=>preset('object'));
  const minus = control('Отдалить',()=>zoom(-.5),'zoomOut');
  const plus = control('Приблизить',()=>zoom(.5),'zoomIn');
  const adjust = element('div');
  adjust.append(minus,plus);
  toolbar.append(fit,here,object,adjust);

  function controls() {
    download.disabled = !valid || printing;
    insert.disabled = !valid || !capacity || printing;
    for (const button of [fit,here,object,minus,plus,selected]) button.disabled = !page || printing;
    close.disabled = cancel.disabled = printing;
  }
  function draw() {
    drawId = 0;
    if (!page || !dialog.open) return;
    try {
      const result = previewStatus(page.render(frame,data.visible,date),data.missing);
      valid = !result.error;
      update(result.error || result.message + (!capacity ?
        ' В разделе 8.2 уже четыре карты. Чтобы добавить другую, удалите одну в деле.' : ''));
    } catch (error) {
      valid = false;
      update(error.name === 'SecurityError' ? 'Браузер запретил экспорт изображения. Снимок не добавлен.' :
        'Не удалось подготовить план. Закройте окно и повторите попытку.');
    }
    controls();
  }
  function move(next) {
    if (!page || printing) return;
    frame = next;
    valid = false;
    controls();
    if (!drawId) drawId = requestAnimationFrame(draw);
  }
  function preset(mode) { move(printCamera(camera,data.visible,mode)); }
  function zoom(delta) { if (frame) move(zoomAt(frame,delta,[W/2,P/2],W,P)); }
  selected.addEventListener('change',()=>{
    data = reportPoints(geo,subject,points,selected.checked);
    preset('fit');
  });
  const shifted = (projection,dx,dy) => cameraState({center:projection.unproject([W/2+dx,P/2+dy])},projection.camera);
  canvas.addEventListener('keydown',event=>{
    if (!page || printing || event.ctrlKey || event.metaKey || event.altKey) return;
    const steps = { ArrowLeft:[-45,0],ArrowRight:[45,0],ArrowDown:[0,35],ArrowUp:[0,-35] };
    if (steps[event.key]) move(shifted(makeProjection(frame,W,P),...steps[event.key]));
    else if (['+','='].includes(event.key)) zoom(.5);
    else if (event.key === '-') zoom(-.5);
    else if (event.key === 'Home') preset('fit');
    else return;
    event.preventDefault();
  });
  canvas.addEventListener('pointerdown',event=>{
    if (!page || printing || !event.isPrimary || event.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    if ((event.clientY-rect.top)/rect.height > P/H) return;
    drag = { id:event.pointerId, x:event.clientX, y:event.clientY, k:W/rect.width, p:makeProjection(frame,W,P) };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',event=>{
    if (event.pointerId === drag?.id) move(shifted(drag.p,(drag.x-event.clientX)*drag.k,(drag.y-event.clientY)*drag.k));
  });
  canvas.addEventListener('lostpointercapture',()=>{ drag = null; });
  dialog.addEventListener('cancel',e=>{ if (printing) e.preventDefault(); });
  dialog.addEventListener('keydown',e=> e.stopPropagation());

  async function save(asPNG) {
    if (!valid || printing || drawId) return;
    printing = true;
    controls();
    try {
      if (canvas.getContext('2d')?.isContextLost?.() || !checkBase(canvas)) {
        valid = false;
        throw new Error('План не отрисован. Нажмите «Все точки» для повторной загрузки.');
      }
      const blob = await png(canvas);
      if (asPNG) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.append(link); link.click(); link.remove();
        setTimeout(()=> URL.revokeObjectURL(link.href),30000);
        return;
      }
      const result = await addAttachments(caseId,[new File([blob],filename,{type:'image/png'})],
        'map',{preserveOriginal:true, mapBinding});
      if (result.added !== 1) throw new Error(result.errors[0] || 'Снимок не сохранён.');
      dialog.close('saved');
    } catch (error) {
      update(error.name === 'QuotaExceededError' ? 'Не хватает места в браузере. Освободите место и повторите сохранение.' :
        error.name === 'SecurityError' ? 'Браузер запретил сохранить изображение.' : error.message || 'Не удалось сохранить снимок.');
    } finally { printing = false; controls(); }
  }
  controls();
  const closed = new Promise(resolve=> dialog.addEventListener('close', resolve, { once:true }));
  document.body.append(dialog);
  try {
    dialog.showModal();
    try {
      const [existing] = await Promise.all([listAttachments(caseId),readyToPrint()]);
      if (!dialog.open) return;
      capacity = existing.filter(item=>item.kind==='map').length < ATTACHMENT_LIMITS.maxMaps;
      page = createPrintPage(canvas,geo);
      frame = printCamera(camera,data.visible);
      draw();
    } catch {
      update('Не удалось загрузить шрифт или открыть хранилище. Проверьте доступность и повторите попытку.');
    }
    await closed;
    if (dialog.returnValue === 'saved') onSaved?.();
  } finally {
    cancelAnimationFrame(drawId);
    page?.destroy();
    dialog.remove();
    if (focus?.isConnected) focus.focus({preventScroll:true});
  }
}
