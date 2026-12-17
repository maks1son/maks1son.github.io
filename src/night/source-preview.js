import {pdfCopyPages} from "./documents.js";
import "./import-review.css";

// Blob URLs live only for this dialog. Do not embed executable file formats.
export function showOriginal(box,file) {
  let disposed=false, url, pages;
  const image=box.querySelector("img"), next=box.querySelector("button");
  const pdf=/\.pdf$/i.test(file.name);
  const status=box.querySelector("small");
  const prev=next.cloneNode(true);
  prev.textContent="← Назад";
  next.before(prev);
  let count=0;
  function display(blob) {
    if(disposed) return;
    if(url) URL.revokeObjectURL(url);
    url=URL.createObjectURL(blob);
    image.src=url;
    image.hidden=false;
    image.onclick=()=>image.parentElement.classList.toggle("zoom");
  }
  async function advance(index){
    prev.disabled=true;
    next.disabled=true;
    try {
      if(index!==count+1) {await pages?.return(); pages=null;}
      if(!pages) pages=pdfCopyPages(await file.arrayBuffer(),index);
      if(disposed) return;
      const page=await pages.next();
      if(disposed) return;
      if(page.done){next.hidden=true;status.textContent="Последняя страница · "+count;return;}
      display(new Blob([page.value.data],{type:"image/jpeg"}));
      count=index;
      status.textContent="Страница "+count+" из "+page.value.total;
      prev.hidden=count===1;
      next.hidden=count===page.value.total;
      image.parentElement.scrollTop=0;
    } catch {status.textContent="Не удалось показать страницу. Сверьте файл отдельно.";}
    finally {prev.disabled=next.disabled=false;}
  }
  if(pdf) {next.onclick=()=>advance(count+1);prev.onclick=()=>advance(count-1);advance(1);}
  else if (/\.(?:png|jpe?g|webp|bmp)$/i.test(file.name)) {
    image.onerror=()=>{status.textContent="Предпросмотр недоступен";};
    display(file);
  } else status.textContent="Для этого формата доступен только извлечённый текст.";
  return ()=>{disposed=true;if(url) URL.revokeObjectURL(url);pages?.return().catch(()=>{});};
}
