// All decoding takes place locally. Store only the canonical original, never
// preview URLs, PDF workers, canvases or detached File handles in a snapshot.
import { xU, putSignerOriginals, renderSignerPhoto, readImageDimensions } from "./attachments.js";
import { de, isCurrentWorkspace } from "./storage.js";
import { f as hashBlob } from "./workspace-zip.js";
import {
  assertSignerRow, checkSignerRef, checkSignerSet, SIGNER_FILE_KIND, SIGNER_FILE_LIMIT,
  SIGNER_PAGE_LIMIT, SIGNER_SET_LIMIT, SIGNER_SET_BYTES as SET_BYTE_LIMIT, signerFileKey
} from "./signer-file-links.js";

const PRINT_EDGE = 2300;
const leased = new Set();
const missing = "Оригинал документа недоступен. Восстановите его из резервной копии.";
const badFile = "Файл повреждён или не читается. Выберите исправный PDF, JPG или PNG.";
const usePdf = "Не удалось преобразовать документ в этом браузере. Сохраните его как PDF и добавьте снова.";
const mismatch = "Расширение файла не соответствует содержимому. Выберите оригинал с верным расширением.";
const tooLarge = "Размер документа больше 32 МиБ. Уменьшите файл или разделите PDF.";
const animated = "Для нескольких кадров или страниц сохраните документ как PDF.";
const blocked = "Документ защищён. Добавьте доступный для печати PDF без пароля.";
const badSet = "Состав комплекта изменился. Проверьте документы перед сохранением.";
const extension = {
  "image/jpeg":["jpg","jpeg","jfif","jpe"], "image/png":["png"], "application/pdf":["pdf"],
  "image/webp":["webp"], "image/bmp":["bmp"], "image/avif":["avif"], "image/heic":["heic","heif"],
  "image/tiff":["tif","tiff"], "image/gif":["gif"]
};
export const SIGNER_FILE_ACCEPT = Object.values(extension).flat().concat("doc","docx").map(x=>"."+x).join(",");
const binary = new TextDecoder("latin1");
const text = (bytes,start,end) => binary.decode(bytes.subarray(start,end));
const aliases = { "image/jpg":"image/jpeg", "image/pjpeg":"image/jpeg", "image/x-png":"image/png", "image/heif":"image/heic",
  "image/x-ms-bmp":"image/bmp", "application/x-pdf":"application/pdf" };
const toBlob = (canvas, quality) => new Promise((resolve,reject) => {
  canvas.toBlob(value => value?.size && value.type === "image/jpeg" ? resolve(value) :
    reject(new Error("Недостаточно памяти для подготовки страницы.")), "image/jpeg", quality);
});

function checkDimensions(width,height) {
  if (!width || !height) throw new Error(badFile);
  if (width > 32767 || height > 32767 || width * height > 50e6) throw new Error("Разрешение снимка больше 50 мегапикселей. Уменьшите изображение.");
}

// A tolerant browser decoder may display a truncated image. Check the PNG
// chunks and the *main* JPEG stream, not just an EXIF thumbnail's end marker.
const crcTable = Uint32Array.from({length:256},(_,i)=>{
  let value=i;
  for (let j=0;j<8;j++) value=value&1 ? 0xedb88320^(value>>>1) : value>>>1;
  return value;
});
function validPngChunk(bytes,view,start,length) {
  let crc=-1;
  const end=start+length+8;
  for (let i=start+4;i<end;i++) crc=crcTable[(bytes[i]^crc)&255]^(crc>>>8);
  return (~crc>>>0)===view.getUint32(end);
}
function validateJpeg(bytes,view) {
  let scan=false, seenScan=false;
  for (let i=2;i<bytes.length;) {
    if (scan) {
      i=bytes.indexOf(255,i);
      if (i<0) break;
    }
    if (bytes[i++]!==255) break;
    while (bytes[i]===255) i++;
    const marker=bytes[i++];
    if (scan && (marker===0 || (marker>=208 && marker<=215))) continue;
    if (marker===217 && seenScan) {
      if (bytes[i]===255 && bytes[i+1]===216) throw new Error(animated);
      return;
    }
    if (marker===1) continue;
    if (!(marker>0) || i+2>bytes.length) break;
    const size=view.getUint16(i);
    if (size<2 || i+size>bytes.length) break;
    scan=marker===218;
    seenScan ||= scan;
    i+=size;
  }
  throw new Error(badFile);
}

// Reject unsupported multipage formats explicitly instead of silently taking
// their first frame. The decoder is the final authority, never just the suffix.
export function sniffSignerFile(bytes,name="",declared="") {
  if (!(bytes instanceof Uint8Array) || !bytes.byteLength) throw new Error("Файл пуст. Выберите другой документ.");
  if (bytes.byteLength > SIGNER_FILE_LIMIT) throw new Error(tooLarge);
  const ext = String(name).trim().toLowerCase().split(".").pop();
  const type = declared.toLowerCase().split(";",1)[0].trim();
  const dv = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const head = text(bytes,0,16);
  let mime;
  if (head.startsWith("%PDF-")) {
    if (!/^%PDF-\d\.\d/.test(head) || !text(bytes,Math.max(0,bytes.length-2048)).includes("%%EOF")) throw new Error(badFile);
    mime = "application/pdf";
  } else if ((bytes[0] === 255 && bytes[1] === 216) || (bytes[0] === 137 && head.slice(1,4) === "PNG")) {
    mime = readImageDimensions(bytes).mime;
    if (mime === "image/jpeg") {
      validateJpeg(bytes,dv);
    } else {
      let end = false;
      for (let i = 8; i + 12 <= bytes.byteLength;) {
        const len = dv.getUint32(i), kind = text(bytes,i+4,i+8);
        if (i + 12 + len > bytes.length || !validPngChunk(bytes,dv,i,len)) throw new Error(badFile);
        if (kind === "acTL") throw new Error(animated);
        if (kind === "IEND") { end = len === 0; break; }
        i += 12 + len;
      }
      if (!end) throw new Error(badFile);
    }
  } else if (head.startsWith("RIFF") && head.slice(8,12) === "WEBP" && bytes.length >= 30) {
    if (dv.getUint32(4,true)+8 !== bytes.length) throw new Error(badFile);
    if (head.endsWith("VP8X")) {
      if (bytes[20] & 2) throw new Error(animated);
      checkDimensions((dv.getUint32(24,true)&0xffffff)+1,(dv.getUint32(26,true)>>>8)+1);
    } else if (head.endsWith("VP8L")) {
      const size = dv.getUint32(21,true);
      checkDimensions(1+(size&0x3fff),1+((size>>>14)&0x3fff));
    } else if (head.endsWith("VP8 ")) checkDimensions(dv.getUint16(26,true)&0x3fff,dv.getUint16(28,true)&0x3fff);
    else throw new Error(badFile);
    mime = "image/webp";
  } else if (head.startsWith("BM") && bytes.length > 26) {
    if (dv.getUint32(14,true) === 12) checkDimensions(dv.getUint16(18,true),dv.getUint16(20,true));
    else checkDimensions(dv.getUint32(18,true),Math.abs(dv.getInt32(22,true)));
    mime = "image/bmp";
  } else if (head.slice(4,8) === "ftyp" && /^(avif|heic|heix|mif1)$/.test(head.slice(8,12))) {
    if (text(bytes,8,Math.min(80,dv.getUint32(0))).includes("avis")) throw new Error(animated);
    mime = head.slice(8,12) === "avif" ? "image/avif" : "image/heic";
  } else if (/^GIF8[79]a/.test(head)) {
    checkDimensions(dv.getUint16(6,true),dv.getUint16(8,true));
    mime = "image/gif";
  } else if (head.startsWith("II*\x00") || head.startsWith("MM\x00*")) {
    // A single bitmap would lose the rest of a TIFF, including a second scan.
    throw new Error(usePdf);
  } else if (/^(docx?|docm|odt|rtf|xls[xm]?|tiff?|heic|heif|avif)$/.test(ext)) {
    throw new Error(usePdf);
  } else throw new Error(badFile);
  if (name && !extension[mime].includes(ext)) throw new Error(mismatch);
  if (type && type !== "application/octet-stream" && (aliases[type] || type) !== mime) throw new Error(mismatch);
  return mime;
}

async function asPage(canvasOrBlob, ref, pageNumber, width, height) {
  const blob = canvasOrBlob instanceof Blob ? canvasOrBlob : await toBlob(canvasOrBlob,.93);
  const data = new Uint8Array(await blob.arrayBuffer());
  let url;
  return {
    document:ref,pageNumber,width,height,data,mime:"image/jpeg",
    // Word uses bytes; convert to base64 only for a preview or print HTML.
    get dataUrl() {
      if (url) return url;
      let payload = "";
      for (let i=0; i<data.length; i+=0x6000) payload += String.fromCharCode(...data.subarray(i,i+0x6000));
      return url = "data:image/jpeg;base64," + btoa(payload);
    }
  };
}

function ensurePageDrawn(canvas,index) {
  const preview = document.createElement("canvas");
  preview.width = preview.height = 96;
  const context = preview.getContext("2d",{willReadFrequently:true});
  if (!context) throw new Error("Недостаточно памяти для проверки страницы.");
  context.drawImage(canvas,0,0,96,96);
  const pixels = context.getImageData(0,0,96,96).data;
  for (let i=0;i<pixels.length;i+=4) {
    if (pixels[i] < 248 || pixels[i+1] < 248 || pixels[i+2] < 248) return;
  }
  throw new Error("Страница " + index + " выглядит пустой. Приложите читаемый скан или PDF.");
}

async function pdfPages(blob, ref, {signal,only,validate=false,onProgress}={}) {
  const [pdfjs,{default:workerUrl}] = await Promise.all([
    import("pdfjs-dist"),import("pdfjs-dist/build/pdf.worker.min.mjs?url")
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc ||= new URL(workerUrl,import.meta.url).href;
  const bytes = await blob.arrayBuffer();
  signal?.throwIfAborted();
  const loading = pdfjs.getDocument({data:bytes, isEvalSupported:false, useWorkerFetch:false,
    stopAtErrors:true, useSystemFonts:true, enableXfa:false, verbosity:0});
  const abort = () => { loading.destroy().catch(()=>{}); };
  signal?.addEventListener("abort",abort,{once:true});
  let pageIndex;
  try {
    const pdf = await loading.promise;
    if (pdf.numPages < 1) throw new Error(badFile);
    if (pdf.numPages > SIGNER_PAGE_LIMIT) throw new Error("Разделите PDF на файлы до " + SIGNER_PAGE_LIMIT + " страниц.");
    if (pdf.isPureXfa) throw new Error(usePdf);
    if (await pdf.getPermissions() != null) throw new Error(blocked);
    if (ref.pageCount != null && ref.pageCount !== pdf.numPages) throw new Error(badSet);
    if (only != null && (!Number.isSafeInteger(only) || only < 1 || only > pdf.numPages)) throw new Error(badSet);
    const pages = [];
    for (let i=only ?? 1;i<=(only ?? pdf.numPages);i++) {
      signal?.throwIfAborted();
      pageIndex = i;
      const page = await pdf.getPage(i);
      const canvas = document.createElement("canvas");
      try {
        const rotation = (page.rotate + (ref.rotation ?? 0)) % 360;
        const {width,height} = page.getViewport({scale:1,rotation});
        const edge = Math.max(width,height);
        if (!(width>0 && height>0 && Number.isFinite(edge)) || edge / Math.min(width,height) > 100) throw new Error(badFile);
        const scale = PRINT_EDGE/edge;
        const viewport = page.getViewport({scale,rotation});
        canvas.width=Math.ceil(viewport.width);
        canvas.height=Math.ceil(viewport.height);
        const ctx = canvas.getContext("2d",{alpha:false});
        if (!ctx) throw new Error("Недостаточно памяти для подготовки страницы.");
        await page.render({canvasContext:ctx,canvas,viewport,intent:"print",background:"white"}).promise;
        signal?.throwIfAborted();
        ensurePageDrawn(canvas,i);
        if (!validate) pages.push(await asPage(canvas,ref,i,canvas.width,canvas.height));
        onProgress?.({done:i,total:pdf.numPages});
      } finally {
        page.cleanup();
        canvas.width = canvas.height = 0;
      }
    }
    return {pageCount:pdf.numPages,pages};
  } catch (error) {
    signal?.throwIfAborted();
    if (error?.name === "PasswordException") throw new Error(blocked);
    if (error?.name === "Error" && /^[А-ЯЁ]/u.test(error.message)) throw error;
    throw new Error(pageIndex ? "Не читается страница " + pageIndex + ". Выберите другой PDF или скан." : badFile);
  } finally {
    signal?.removeEventListener("abort",abort);
    await loading.destroy().catch(()=>{});
  }
}

async function decode(blob,ref,options={}) {
  const {signal,validate,only} = options;
  signal?.throwIfAborted();
  if (blob.type === "application/pdf") return pdfPages(blob,ref,options);
  if ((ref.pageCount != null && ref.pageCount !== 1) || (only != null && only !== 1)) throw new Error(badSet);
  if (blob.type === "image/gif") {
    if (!globalThis.ImageDecoder) throw new Error(usePdf);
    const decoder = new ImageDecoder({data:await blob.arrayBuffer(),type:blob.type});
    try {
      await decoder.tracks.ready;
      if (decoder.tracks.selectedTrack?.frameCount !== 1) throw new Error(animated);
    } finally { decoder.close(); }
  }
  try {
    const rendered = await renderSignerPhoto(blob, ref.rotation ?? 0, PRINT_EDGE, .93, signal, canvas=>ensurePageDrawn(canvas,1));
    checkDimensions(rendered.originalWidth,rendered.originalHeight);
    return {pageCount:1,pages:validate ? [] : [await asPage(rendered.file,ref,1,rendered.width,rendered.height)]};
  } catch (error) {
    signal?.throwIfAborted();
    if (error?.message?.startsWith("Страница ")) throw error;
    if (/^image\/(?:hei|avif)/.test(blob.type)) throw new Error(usePdf);
    throw new Error(error?.message?.startsWith("Не хватает") ? error.message : badFile);
  }
}

// Used both for imports and by archive restoration. Count and decode every
// page before acknowledging success. Failure of any file leaves the old set.
export async function validateSignerBlob(row, ref, {signal}={}) {
  if (!(row?.blob instanceof Blob) || !row.blob.size || row.blob.size > SIGNER_FILE_LIMIT) throw new Error(missing);
  const mime = sniffSignerFile(new Uint8Array(await row.blob.arrayBuffer()),ref.filename,row.blob.type);
  if (mime !== row.mime) throw new Error(mismatch);
  await decode(row.blob,ref,{signal,validate:true});
}

export async function importSignerFiles(files,{type="other",existing=[],signal,onProgress}={}) {
  const selected = Array.from(files ?? []);
  if (!selected.length) return [];
  checkSignerSet(existing);
  if (existing.length+selected.length > SIGNER_SET_LIMIT) throw new Error("Слишком много документов для одного комплекта.");
  const known = new Set(existing.map(ref=>ref.hash)), entries = [], refs = [];
  let total = existing.reduce((n,ref)=>n+(ref.size || 0),0);
  for (const [i,file] of selected.entries()) {
    signal?.throwIfAborted();
    const prefix = selected.length > 1 ? "Файл " + (i+1) + ". " : "";
    try {
      if (!file?.size) throw new Error("Файл пуст. Выберите другой документ.");
      if (file.size > SIGNER_FILE_LIMIT) throw new Error(tooLarge);
      total += file.size;
      if (total>SET_BYTE_LIMIT) throw new Error("Комплект больше 128 МиБ. Уменьшите размер исходных файлов.");
      const raw = new Uint8Array(await file.arrayBuffer());
      if (raw.byteLength !== file.size) throw new Error(badFile);
      const mime = sniffSignerFile(raw,file.name,file.type);
      const blob = new Blob([raw],{type:mime});
      const hash = await hashBlob(blob,signal);
      if (known.has(hash)) throw new Error("Такой документ уже в комплекте. Выберите другой файл.");
      known.add(hash);
      const filename = String(file.name || "Документ").normalize("NFC").replace(/[\\/\u0000-\u001f]/g,"_");
      const ref = {id:crypto.randomUUID(),hash,filename,name:filename.replace(/\.[^.]+$/,"") || "Документ",type,
        number:"",issuedAt:"",issuer:"",validFrom:"",validTo:"",included:true,rotation:0,mime,size:blob.size};
      onProgress?.({done:i,total:selected.length});
      ref.pageCount=(await decode(blob,ref,{signal,validate:true})).pageCount;
      refs.push(ref);
      entries.push({id:signerFileKey(hash),kind:SIGNER_FILE_KIND,sha256:hash,pageCount:ref.pageCount,mime,size:blob.size,blob});
    } catch (error) {
      signal?.throwIfAborted();
      throw new Error(prefix + (error?.name === "Error" ? error.message : badFile));
    }
  }
  checkSignerSet([...existing,...refs]);
  signal?.throwIfAborted();
  await putSignerOriginals(entries,signal);
  for (const ref of refs) {
    signal?.throwIfAborted();
    await readSignerFile(ref,{signal});
    leased.add(ref.hash);
  }
  onProgress?.({done:selected.length,total:selected.length});
  return refs;
}

export async function readSignerFile(ref,{signal,lease=false}={}) {
  signal?.throwIfAborted();
  const key = checkSignerRef(ref);
  if (lease) leased.add(ref.hash);
  const row = await xU(store=>de(store.get(key)));
  if (!row?.blob?.size || row.blob.size > SIGNER_FILE_LIMIT) throw new Error(missing);
  const digest = await hashBlob(row.blob,signal);
  assertSignerRow(row,ref,digest);
  if (!isCurrentWorkspace()) throw new Error("Рабочее место изменилось. Обновите страницу.");
  return row.blob;
}

export async function previewSignerPage(ref,pageNumber=1,{signal}={}) {
  const blob = await readSignerFile(ref,{signal});
  return (await decode(blob,ref,{only:pageNumber,signal})).pages[0];
}

export async function signerPages(documents=[],{signal}={}) {
  const result = [];
  let bytes = 0;
  for (const ref of checkSignerSet(documents)) {
    if (ref.included === false) continue;
    const blob = await readSignerFile(ref,{signal});
    const {pages} = await decode(blob,ref,{signal});
    for (const page of pages) {
      bytes += page.data.byteLength;
      if (bytes>SET_BYTE_LIMIT) throw new Error("Копии для печати больше 128 МиБ. Уменьшите размер сканов.");
      result.push(page);
    }
  }
  signal?.throwIfAborted();
  return result;
}

export async function verifySignerFiles(documents=[],{signal}={}) {
  const issues = [];
  try { checkSignerSet(documents); }
  catch (error) { return {ok:false,issues:[{id:"",message:error.message}]}; }
  for (const ref of documents) {
    try {
      const blob = await readSignerFile(ref,{signal});
      await decode(blob,ref,{signal,validate:true});
    } catch (error) {
      signal?.throwIfAborted();
      issues.push({id:ref.id,message:error.message});
    }
  }
  return {ok:!issues.length,issues};
}

// A report package is not a full backup. Only the selected signer's included
// pages belong here; in particular it must not carry a previous issue's scans.
export async function addSignerFilesToZip(zip,objectData,{signal,incompleteReason=""}={}) {
  const snapshot = objectData?.signerSnapshot;
  if (!snapshot && !incompleteReason) return {count:0,hashes:[]};
  const docs = checkSignerSet(snapshot?.documents ?? []).filter(ref=>ref.included !== false);
  const manifest = [];
  for (const [index,ref] of docs.entries()) {
    const blob = await readSignerFile(ref,{signal});
    const suffix = extension[blob.type]?.[0];
    if (!suffix) throw new Error(mismatch);
    const path = "06_Документы_оценщика/" + String(index+1).padStart(2,"0") + "_" + ref.hash + "." + suffix;
    zip.file(path,await blob.arrayBuffer(),{createFolders:false});
    manifest.push({...ref,path});
  }
  if (manifest.length || incompleteReason) zip.file("06_Документы_оценщика/manifest.json",JSON.stringify({
    schemaVersion:1,personRevisionId:snapshot?.personRevisionId,organizationRevisionId:snapshot?.organizationRevisionId,
    referenceDate:snapshot?.referenceDate,documents:manifest,
    ...(incompleteReason ? {incomplete:true,issue:incompleteReason} : {})
  },null,2),{createFolders:false});
  return {count:docs.length,hashes:docs.map(ref=>ref.hash)};
}

export async function cleanupSignerFiles() {
  const {cleanUnlinkedSignerFiles} = await import("./workspace-databases.js");
  return cleanUnlinkedSignerFiles(leased);
}
