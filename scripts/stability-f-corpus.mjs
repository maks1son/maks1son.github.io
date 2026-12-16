// Synthetic, independently authored verification material. No calls to application code.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
assert.ok(process.argv[2], 'Choose a new directory for the synthetic holdout.');
const root=resolve(process.argv[2]);
const material=join(root,'material');
await mkdir(root,{recursive:true});
await mkdir(material);
const lock=[];
async function save(name,data){
  await writeFile(join(material,name),data);
  lock.push(createHash('sha256').update(data).digest('hex')+'  material/'+name);
}
const formats=['avito','cian','domclick','volga','yandex','other'];
const labels={
  version:1,synthetic:true,asOf:'2026-12-16T08:13:00.000Z',
  scored:['source','address','house','building','price','quotedPerSqm','area','livingArea','kitchenArea','rooms','studio','floor','totalFloors','publishedAt','yearBuilt','wallMaterial'],items:[]
};
const streets=['Янтарная','Аметистовая','Малахитовая','Тёплая','Лазурная','Платиновая','Балтийская','Песочная','Пихтовая','Звёздная','Чайная','Мастерская','Бархатная','Ореховая'];
const place=['Тольятти','Самара','Жигулёвск'];
const names=['Авито','Циан','Домклик','Волга-Инфо','Яндекс Недвижимость',null];
const titles=['Авито','ЦИАН','Домклик','Волга-Инфо','Яндекс Недвижимость','Продажа квартиры'];
const decimal=v=>String(v).replace('.',',');
const group=(v,sep=' ')=>String(v).replace(/(\d)(?=(\d{3})+$)/g,'$1'+sep);
const quote=(v,s)=>[group(v)+' руб./м²',group(v)+' ₽/м²','Цена за м²: '+group(v)+' руб.',group(v)+' рублей за м²',group(v)+' руб. за кв. м','Стоимость 1 м²: '+group(v)+' ₽'][s%6];
const declared=(v,s)=>['Цена: '+group(v)+' руб.',group(v,'\u00a0')+' ₽','Стоимость: '+group(v)+' руб.','Цена объекта: '+group(v,'\u202f')+' ₽','Цена: '+v+' руб.','Цена квартиры '+group(v)+' ₽'][s%6];
function entry(k,j){
  const image=j>=10, medium=image?'image':'text';
  const format=formats[k], id=medium[0]+'-stable-'+format+'-'+String(j+1).padStart(2,'0');
  const file=id+(image?'.png':'.txt');
  const city=place[(k+j)%place.length];
  const street=streets[(j+3*k)%streets.length];
  const house=String(146+k*31+j*4)+[null,'/3','А',null,'/1','Б',null,'/2',null,null,'/4','А',null,null][j];
  const building=[1,4,8,11].includes(j) ? String(k+1) : null;
  const full=house.replace(/null$/,'');
  const address=city+', '+(j%3===0?'улица ':'ул. ')+street+', '+(j%2?'':'д. ')+full+(building?', корп. '+building:'');
  const area=(338+19*j+31*k)/10;
  const price=3230000+19000*j+216000*k;
  const shown=Math.round(price/area)+[1,3,-4,-1,2,-2][k];
  const floor=1+(k+j)%8;
  const e=Object.fromEntries(labels.scored.map(key=>[key,null]));
  e.source=names[k];
  let lines=[titles[k]];
  const put=(keys,text)=>{Object.assign(e,keys);lines.push(text);};
  if(j!==9) put({address,house:full,building},(j%4===0?'Адрес: ':'')+address);
  switch(j) {
    case 0:
      put({price},declared(price,k));put({quotedPerSqm:shown},quote(shown,k));
      put({area},'Общая площадь: '+decimal(area)+' м²');put({rooms:2},'Количество комнат: 2');
      put({floor,totalFloors:12},'Этаж: '+floor+'/12');
      put({yearBuilt:1993+k},'Год постройки: '+(1993+k));
      break;
    case 1:
      put({livingArea:26.3},'Жилая площадь: 26,3 м²');put({kitchenArea:7.8},'Площадь кухни: 7,8 м²');
      put({area},'Общая площадь: '+decimal(area)+' м²');put({price},declared(price,k+1));
      lines.push('Платёж по ипотеке: 23 600 ₽ в месяц');
      put({floor,totalFloors:9},'Этаж '+floor+' из 9');
      break;
    case 2:
      put({studio:true},'Квартира-студия');put({area},'Площадь квартиры: '+decimal(area)+' м²');
      lines.push('Старая цена: '+group(price+150000)+' ₽');
      put({price},declared(price,k));put({quotedPerSqm:shown},quote(shown,k+2));
      put({publishedAt:'2026-11-18'},'Опубликовано: 18.11.2026');
      break;
    case 3:
      put({rooms:2,area,floor,totalFloors:16},'2-комн. квартира, '+decimal(area)+' м², '+floor+'/16 эт.');
      put({price},declared(price,k));put({wallMaterial:'кирпич'},'Материал стен: кирпичный');
      put({publishedAt:'2026-12-08'},'Опубликовано: 8 декабря 2026');
      break;
    case 4:
      put({price},declared(price,k+3));put({area},'Общая площадь, м²: '+decimal(area));
      put({quotedPerSqm:shown},quote(shown,k+3));put({floor:1,totalFloors:5},'Этаж: 1 из 5');
      put({wallMaterial:'панель'},'Панельный дом');
      break;
    case 5:
      put({price},declared(price,k+2));put({livingArea:23},'Жилая площадь 23 кв. м');
      put({kitchenArea:9.2},'Кухня: 9,2 м²');put({area},'Общая площадь '+area+' м²');
      put({floor:8,totalFloors:8},'8-й этаж из 8');
      lines.push('Ежемесячный платёж','27 500 руб.');
      break;
    case 6:
      lines.push('Ипотека: от 33 000 ₽/мес','Старая цена: '+group(price)+' руб.');
      put({area},'Общая площадь: '+decimal(area)+' м²');put({yearBuilt:2008},'Год постройки: 2008');
      put({floor:6,totalFloors:15},'Этаж: 6 из 15');
      break;
    case 7:
      put({area},'Общая площадь: '+decimal(area)+' кв. м');put({quotedPerSqm:shown},quote(shown,k+5));
      put({rooms:3},'Комнат: 3');put({wallMaterial:'монолит'},'Тип дома: монолитный');
      lines.push('Цена по запросу');break;
    case 8:
      put({price},declared(price,k+1));put({area},'Общая площадь '+decimal(area)+' м²');
      put({floor,totalFloors:10},'Этаж '+floor+' из 10');
      put({publishedAt:'2026-12-15'},'Опубликовано: вчера');put({rooms:2},'Двухкомнатная квартира');break;
    case 9:
      lines.push('Нет точного адреса','Рассчитайте ипотеку','от 38 460 ₽ в месяц','Первоначальный взнос 750 000 руб.','Прежняя цена: '+group(price)+' ₽');
      break;
    case 10:
      put({price},declared(price,k));put({quotedPerSqm:shown},quote(shown,k));
      put({area},'Общая площадь: '+decimal(area)+' м²');put({floor,totalFloors:14},'Этаж: '+floor+' из 14');
      put({livingArea:31.1},'Жилая площадь: 31,1 м²');put({yearBuilt:1994},'Год постройки: 1994');break;
    case 11:
      put({area},'Общая площадь: '+decimal(area)+' м²');put({kitchenArea:11.4},'Кухня: 11,4 м²');
      put({price},declared(price,k+2));put({quotedPerSqm:shown},quote(shown,k+2));
      put({publishedAt:'2026-11-23'},'Опубликовано: 23.11.2026');
      lines.push('Ипотека: 23 600 руб./мес');break;
    case 12:
      lines.push('Старая цена: '+group(price+50000)+' руб.');
      put({price},declared(price,k));put({studio:true},'Студия');
      put({floor:5,totalFloors:5},'Этаж: 5 из 5');put({area},'Общая площадь: '+decimal(area)+' м²');
      put({wallMaterial:'кирпич'},'Материал стен: кирпичный');break;
    case 13:
      put({quotedPerSqm:shown},quote(shown,k+1));
      put({livingArea:35},'Жилая площадь: 35 м²');put({area},'Общая площадь: '+decimal(area)+' м²');
      put({rooms:3},'Количество комнат: 3');put({floor,totalFloors:12},'Этаж '+floor+' из 12');
      lines.push('Цена квартиры не указана');break;
  }
  return {id,format,medium,case:j+1,file,expected:e,lines};
}
let browser;
try {
  browser=await chromium.launch({headless:true});
  const p=await browser.newPage({viewport:{width:980,height:660},deviceScaleFactor:1});
  await p.setContent('<!doctype html><meta charset="utf-8"><html lang="ru"><body style="margin:0"><main></main></body></html>');
  for(let k=0;k<6;k++) for(let j=0;j<14;j++){
    const {lines,...row}=entry(k,j);
    let bytes;
    if(j<10) bytes=lines.join('\n')+'\n';
    else {
      const render={font:['DejaVu Sans','Liberation Sans','DejaVu Sans','Noto Sans'][j-10],size:[29,25,26,27][j-10],
        header:['#152b4c','#0c4f4d','#131b23','#212759','#71283c','#29362d'][k],
        background:['#fff','#f8fbff','#f2f4ef','#ffffff'][j-10],text:j===12?'#222b35':'#101010'};
      await p.evaluate(async ({lines,render})=>{
        const main=document.querySelector('main');
        main.replaceChildren();
        main.style.cssText='padding:32px 26px;box-sizing:border-box;min-height:660px;background:'+render.background+
          ';color:'+render.text+';font:'+render.size+'px/1.76 "'+render.font+'", sans-serif';
        for(const [i,t] of lines.entries()) {
          const line=document.createElement('div');line.textContent=t;
          if(i===0)line.style.cssText='font-size:1.13em;font-weight:600;margin-bottom:12px;color:'+render.header;
          main.append(line);
        }
        await document.fonts.ready;
        if(main.scrollWidth>innerWidth||main.scrollHeight>innerHeight)throw Error('Synthetic reference clipped');
      },{lines,render});
      bytes=await p.screenshot({type:'png'});
      row.transcript=lines.join('\n');
    }
    await save(row.file,bytes);labels.items.push(row);
  }
  await save('labels.json',JSON.stringify(labels,null,2)+'\n');
  const seal=lock.sort().join('\n')+'\n';
  await writeFile(join(root,'corpus-files.sha256'),seal);
  console.log(labels.items.length,'synthetic examples; seal:',createHash('sha256').update(seal).digest('hex'));
}finally{await browser?.close();}
