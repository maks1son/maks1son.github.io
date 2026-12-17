import "./print-preview.css";

// One immutable print tree for the screen preview and the browser's print engine.
// Do not destroy it on afterprint: the user may cancel, reread and print again.
export function previewPrint(root,dispose) {
  const app=document.getElementById("app"), origin=document.activeElement;
  const wasInert=app.inert;
  const controls=document.createElement("nav");
  controls.className="c17-print-bar";
  controls.innerHTML=`<strong>Краткая версия</strong>
    <button type="button" class="btn btn-primary" data-c17-print>Печать / PDF</button>
    <button type="button" class="btn btn-secondary" data-c17-close-print>Закрыть</button>`;
  root.prepend(controls);
  const paper=root.querySelector(".print-doc");
  paper.tabIndex=0;
  paper.setAttribute("aria-label","Содержание краткой версии");
  root.setAttribute("role","dialog");
  root.setAttribute("aria-modal","true");
  root.setAttribute("aria-label","Предпросмотр краткой версии для печати");
  root.classList.add("c17-preview");
  app.inert=true;
  document.body.classList.add("c17-reading");
  const print=controls.querySelector("[data-c17-print]");
  const close=controls.querySelector("[data-c17-close-print]");
  let open=true;
  const exit=()=>{
    if(!open)return;
    open=false;
    window.removeEventListener("pagehide",exit);
    window.removeEventListener("popstate",exit);
    document.body.classList.remove("c17-reading");
    app.inert=wasInert;
    dispose();
    if(origin?.isConnected)origin.focus({preventScroll:true});
  };
  root.addEventListener("keydown",event=>{
    if(event.key==="Escape"){
      event.stopPropagation();
      event.preventDefault();
      exit();
    }else if(event.key==="Tab"){
      if(event.shiftKey && event.target===print){event.preventDefault();paper.focus();}
      else if(!event.shiftKey && event.target===paper && !paper.querySelector("a[href]")){
        event.preventDefault();print.focus();
      }else if(!event.shiftKey && event.target===[...paper.querySelectorAll("a[href]")].at(-1)){
        event.preventDefault();print.focus();
      }
    }
  });
  close.onclick=exit;
  print.onclick=()=>window.print();
  window.addEventListener("pagehide",exit);
  window.addEventListener("popstate",exit);
  print.focus({preventScroll:true});
  return exit;
}
