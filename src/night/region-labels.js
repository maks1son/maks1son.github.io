// Display anchors only. Never use locality centres as property locations.
const areas = [
  [/поволжский(?=$|[\s,.)])/iu,"Поволжский",[49.764,53.588]],
  [/(?:^|[,\s])(?:г\.?\s*)?самара(?=$|[\s,])/iu,"Самара",[50.19,53.22]],
  [/(?:^|[,\s])(?:г\.?\s*)?тольятти(?=$|[\s,])/iu,"Тольятти",[49.4,53.51]]
];
export function localityGroups(points) {
  return areas.flatMap(([pattern,title,anchor],index)=>{
    const ids=points.filter(point=>!point.coordinates && point.library &&
      areas.findIndex(([re])=>re.test(point.address))===index).map(point=>point.id);
    return ids.length ? [{ids,title,anchor}] : [];
  });
}
export function regionalLabels(view,open) {
  const labels=[];
  return {
    update(groups){
      labels.splice(0).forEach(({button})=>button.remove());
      for (const group of groups) {
        const button=document.createElement("button");
        button.type="button";
        button.className="ls-region-label";
        button.textContent=group.title+" · "+group.ids.length;
        button.title="Адреса без точных координат. Показана группа по населённому пункту.";
        button.onclick=()=>open(group.ids);
        view.append(button);
        labels.push({button,anchor:group.anchor});
      }
    },
    draw(renderer){
      if (!renderer) return;
      for (const {button,anchor} of labels) {
        const [x,y]=renderer.project(anchor);
        button.hidden=!(x>=0 && x<=view.clientWidth && y>=0 && y<=view.clientHeight);
        button.style.left=Math.max(76,Math.min(view.clientWidth-76,x))+"px";
        button.style.top=Math.max(26,Math.min(view.clientHeight-26,y))+"px";
      }
    }
  };
}
