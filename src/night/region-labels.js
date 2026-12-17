import {cityCentres} from './listing-city-centres.js';
// These anchors never become coordinates of a property or evidence for distances.
const regional=[['Поволжский',49.764,53.588],['Самара',50.19,53.22],['Тольятти',49.4,53.51]];
const norm=s=>String(s||'').normalize('NFC').trim().toLocaleLowerCase('ru').replaceAll('ё','е').replace(/\s+/gu,' ');
const cities=new Map([...regional,...cityCentres].map(row=>[norm(row[0]),row]));
export function settlementAnchor(address) {
 const pieces=norm(address).split(/[;,]/u).map(x=>x.trim());
 const names=pieces.map((x,i)=>{const pref=x.match(/^(?:г(?:ород)?\.?\s+|г\.(?=[а-я])|мкр(?:н)?\.?\s+|микрорайон\s+|пос(?:[её]лок)?\.?\s+|пгт\.?\s+|п\.\s*)(.+)$/u);return cities.get(pref?pref[1]:(i===0?x:''));}).filter(Boolean);
 if(names.some(x=>x[0]==='Тольятти')&&names.some(x=>x[0]==='Поволжский'))return regional[0];
 return names.length===1||names.every(x=>x[0]===names[0]?.[0]) ? names[0] : undefined;
}
export function localityGroups(points) {
 const groups=new Map();
 for (const p of points) {if(!p.library||p.coordinates)continue;const city=settlementAnchor(p.address);if(!city)continue;
 const [title,x,y]=city;let g=groups.get(title);if(!g)groups.set(title,g={title,anchor:[x,y],ids:[]});g.ids.push(p.id);}
 const order=s=>{const k=regional.findIndex(r=>r[0]===s);return k===-1?4:k};
 return [...groups.values()].sort((a,b)=>order(a.title)-order(b.title)||a.title.localeCompare(b.title,'ru'));
}
export function regionalLabels(view,open){
 let groups=[],buttons=[],key='';
 const note=document.createElement('span');note.className='ls-coverage-note';note.append('Схема · улицы только в Тольятти. ');const credit=document.createElement('a');credit.href='https://www.geonames.org/';credit.target='_blank';credit.rel='noopener noreferrer';credit.textContent='GeoNames';const license=document.createElement('a');license.href='https://creativecommons.org/licenses/by/4.0/';license.target='_blank';license.rel='noopener noreferrer';license.textContent='CC BY 4.0';note.append(credit,' · ',license);view.append(note);
 const reset=()=>{buttons.forEach(b=>b.remove());buttons=[]};
 return {update(newGroups){groups=newGroups;},
 draw(renderer){if(!renderer)return;if(note.parentNode!==view)view.append(note);
 const bins=[];for(const g of groups){const [x,y]=renderer.project(g.anchor);if(x<0||y<0||x>view.clientWidth||y>view.clientHeight)continue;
 let b=bins.find(b=>Math.abs(b.x-x)<115&&Math.abs(b.y-y)<47);if(!b)bins.push(b={x,y,groups:[]});b.groups.push(g);}
 const next=bins.map(b=>b.groups.map(g=>g.title+':'+g.ids.join(',')).join('/')).join('|');
 if(!buttons.length||next!==key){reset();key=next;for(const b of bins){const city=b.groups.map(g=>g.title),ids=b.groups.flatMap(g=>g.ids);const n=document.createElement('button');n.type='button';n.className='ls-region-label';n.textContent=(city.length===1?city[0]:'Города: '+city.length)+' · '+ids.length;n.title=city.join(', ')+'. Показан центр населённого пункта, а не адрес дома.';n.setAttribute('aria-label',n.textContent+'. '+n.title);n.onclick=()=>open(ids,city);view.append(n);buttons.push(n);}}
 bins.forEach((b,i)=>{buttons[i].style.left=Math.max(65,Math.min(view.clientWidth-65,b.x))+'px';buttons[i].style.top=Math.max(28,Math.min(view.clientHeight-28,b.y))+'px';});}};
}
