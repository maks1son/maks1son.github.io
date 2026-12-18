// The browser address bar and the price use Latin characters and digits.
// Read that strip separately. Never persist search parameters, tabs or contacts.
export async function readListingHeader(image, signal) {
  if (image.width <= image.height || image.width < 900) return "";
  const canvas=document.createElement("canvas");
  const scale=Math.min(2,4000/image.width);
  canvas.width=Math.round(image.width*scale);
  canvas.height=Math.min(850,Math.round(image.height*scale*.36));
  canvas.getContext("2d").drawImage(image,0,0,canvas.width,image.height*scale);
  let worker;
  try {
    const {russianWorker}=await import("./local-ocr.js");
    worker=await russianWorker(()=>{},signal,"eng");
    await worker.setParameters({tessedit_pageseg_mode:"11"});
    const result=await worker.recognize(canvas);
    return result.data.text;
  } catch {
    signal?.throwIfAborted?.();
    return "";
  } finally {
    canvas.width=0;
    await worker?.terminate();
  }
}

export function listingScreenText(text, header) {
  const match=header.match(/\bavito\.ru\/([a-z0-9_-]+)\/kvartiry\/([a-z0-9._-]+)/i);
  if (!/Показать на карте|Показать телефон|О квартире|квартира,/i.test(text)) return text;
  const lines=text.split(/\n+/).map(s=>s.trim()).filter(Boolean);
  const fields=match || /на авито/i.test(text) ? ["Авито"] : [];
  const slug=match?.[2] || "";
  if(/_\d{7,12}$/.test(slug)) fields.push("https://"+match[0]);
  const rooms=slug.match(/^([1-9])-k[._]/i)?.[1] ||
    header.match(/^ *([1-9])-[Kk]\. [^,]+, *\d+[.,]?\d* [Mm]/m)?.[1] ||
    header.match(/^[a-z0-9]+ KOMHaT: ([1-9]) *$/im)?.[1];
  if(rooms) fields.push("Количество комнат: "+rooms);
  const area=text.match(/(?:общая площадь:|квартира,)\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*м[²2?*®%]?/i)?.[1];
  if(area) fields.push("Общая площадь: "+area+" м²");
  const floor=text.match(/(?:этаж:\s*|,\s*)(\d{1,2})\s*(?:из|\/)\s*(\d{1,2})(?=\s*(?:эт|$))/im);
  if(floor) fields.push("Этаж: "+floor[1]+" из "+floor[2]);
  const priceRows=[...header.matchAll(/^ *(\d{1,3}(?: ?\d{3}){2}) *(?:[#₽P£]|RUB)/gim)];
  const prices=new Set(priceRows.map(row=>Number(row[1].replaceAll(" ",""))));
  const price=prices.size===1 ? [...prices][0] : null;
  const rate=header.match(/^ *(\d{1,3} ?\d{3}) *P *3a[mM]/im)?.[1]?.replaceAll(" ","");
  if (!match && (!price || !rate || !area)) return text;
  // A rate is a cross-check, never a substitute for the asking price.
  if(price && (!area || !rate || Math.abs(price/Number(area.replace(",","."))-Number(rate))<=1))
    fields.push(price+" ₽");
  const end=lines.findIndex(line=>/Показать на карте/i.test(line));
  const nearby=end<0 ? lines : lines.slice(Math.max(0,end-6),end);
  const street=nearby.find(line=>/(?:^|, )(?:ул\.|улица |пр-т |проспект |б-р |пер\.|шоссе )/i.test(line));
  if(street) {
    let address=street.replace(/обл\. (?=[А-ЯЁ])/u,"обл., ");
    const tail=nearby.at(-1);
    if(street!==tail && !/\d[а-я]?$/i.test(street) && /^(?:[А-ЯЁ][а-яё-]+, )?\d{1,4}[а-яА-Я]?(?:\/\d+)?$/u.test(tail))
      address+=" "+tail;
    if(/\d[а-я]?$/i.test(address)) fields.push("Адрес: "+address);
  }
  const living=header.match(/^\s*[XxЖ][a-z]+ [a-z0-9]+: (\d{1,3}(?:[.,]\d+)?) [mM][*?%²2]?\s*$/im)?.[1];
  for(let line of lines) {
    if (living && area && Number(living.replace(",",".")) < Number(area.replace(",",".")) && /^Жилая площадь:/i.test(line)) line="Жилая площадь: "+living+" м²";
    if(/^(?:Площадь кухни|Жилая площадь|Санузел|Ремонт|Балкон или лоджия|Материал стен|Год постройки|Тип дома|Лифт|Мебель):/i.test(line))
      fields.push(line.replace(/(\d) м[?®*%]$/,"$1 м²"));
  }
  return fields.join("\n");
}

// A desktop ad has a separate sidebar. Keep the characteristic table
// independent of the address and of mortgage widgets in the right column.
export async function desktopOffer(bitmap,signal,onProgress) {
  const header=await readListingHeader(bitmap,signal);
  const browserBar=/\bavito\.ru\/[a-z0-9_-]+\/kvartiry\//i.test(header);
  if (!browserBar && !/^ *\d{1,3} ?\d{3} *P *3am/im.test(header)) return null;
  const {russianWorker}=await import("./local-ocr.js");
  const worker=await russianWorker(()=>{},signal);
  const canvas=document.createElement("canvas");
  async function column(x,y,w,h) {
    signal?.throwIfAborted?.();
    const scale=Math.min(2,4000/bitmap.width,2400/bitmap.height);
    canvas.width=Math.round(bitmap.width*w*scale);
    canvas.height=Math.round(bitmap.height*h*scale);
    canvas.getContext("2d").drawImage(bitmap,bitmap.width*x,bitmap.height*y,bitmap.width*w,bitmap.height*h,0,0,canvas.width,canvas.height);
    return (await worker.recognize(canvas)).data;
  }
  try {
    await worker.setParameters({tessedit_pageseg_mode:"11"});
    onProgress?.({stage:"Проверка адреса и цены…",pct:40});
    const side=await column(.646,browserBar ? .09 : 0,.21,browserBar ? .32 : .36);
    if(!/Показать на карте|Показать телефон/i.test(side.text)) return null;
    onProgress?.({stage:"Чтение характеристик квартиры…",pct:65});
    const body=await column(.17,browserBar ? .09 : 0,.475,browserBar ? .91 : 1);
    const raw=side.text+"\n"+body.text;
    const text=listingScreenText(raw,header);
    return text!==raw ? {text,confidence:Math.min(side.confidence,body.confidence)} : null;
  } finally { canvas.width=0; await worker.terminate(); }
}
