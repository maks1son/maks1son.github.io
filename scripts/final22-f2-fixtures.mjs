import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {createRequire} from 'node:module'
import JSZip from 'jszip'
const where=path.resolve(process.argv[2]||'artifacts/f2/fixtures');await fs.mkdir(where,{recursive:true})
const save=(name,blob)=>fs.writeFile(path.join(where,name),blob)
const A=[['Класс','Торг, %','Множитель, коэф.','Интервал, %'],['Группа А','−6%','0,94','4–8%'],['Группа Б','−0,5%','1,03',''],['Группа В','0%','—','н/д']]
const B=[['Класс','Торг, %','Множитель, коэф.','Интервал, %'],['Группа Г','−3,75%','1,14','−9…−4%'],['Группа Д','0%','0,87',''],['Группа Е','−11%','—','н/д']]
const C=[['Категория','Сделки, %','','Аренда, %',''],['','Минимум','Максимум','Минимум','Максимум'],['Жильё','−11','−7','−8','−2'],['Квартиры','−9','−5','−7','0']]
const D=[...C.slice(0,2),['Таунхаусы','−3','−2','−5','−1'],['Новый дом','−8','0','−9','−6']]
const notes=['* Сноска А: только тестовая выборка.','* Сноска Б: отдельная тестовая выборка.']
const truth={A,B,C,D,notes,reportedB2:{value:-3.75,unit:'%',page:2,address:'B2'},holdout:{discount:-6,range:[4,8],coefficient:0.94,zero:0}}
await save('truth.json',JSON.stringify(truth,null,2)+'\n')
const x='http://schemas.openxmlformats.org/spreadsheetml/2006/main',w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',off='http://schemas.openxmlformats.org/officeDocument/2006/relationships',r='http://schemas.openxmlformats.org/package/2006/relationships'
const xml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
const rel=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+off+'/'+type+'" Target="'+target+'"/>'
const rels=v=>'<Relationships xmlns="'+r+'">'+v+'</Relationships>'
const types=s=>'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+s+'</Types>'
const override=(name,type)=>'<Override PartName="/'+name+'" ContentType="application/vnd.openxmlformats-officedocument.'+type+'+xml"/>'
const ws=(rows,kind, merges='')=>'<worksheet xmlns="'+x+'"><sheetData>'+rows.map((line,i)=>'<row r="'+(i+1)+'">'+line.map((v,j)=>{
 const address=String.fromCharCode(65+j)+(i+1)
 if(kind==='check'&&address==='B3')return '<c r="B3"><f>1+1</f><v>987654</v></c>'
 return '<c r="'+address+'" t="inlineStr"><is><t>'+xml(v)+'</t></is></c>'
}).join('')+'</row>').join('')+'</sheetData>'+merges+'</worksheet>'
const merges='<mergeCells count="2"><mergeCell ref="B1:C1"/><mergeCell ref="D1:E1"/></mergeCells>'
const z=async(name,parts)=>{const a=new JSZip();for(const [p,v] of Object.entries(parts))a.file(p,v);await save(name,await a.generateAsync({type:'nodebuffer'}))}
const wb={
 '[Content_Types].xml':types(override('xl/workbook.xml','spreadsheetml.sheet.main')+[1,2,3].map(i=>override('xl/worksheets/sheet'+i+'.xml','spreadsheetml.worksheet')).join('')),
 '_rels/.rels':rels(rel('r1','officeDocument','xl/workbook.xml')),
 'xl/workbook.xml':'<workbook xmlns="'+x+'" xmlns:r="'+off+'"><sheets><sheet name="Основная" sheetId="1" r:id="r1"/><sheet name="Продолжение" sheetId="2" r:id="r2"/><sheet name="Контроль формул" sheetId="3" r:id="r3"/><sheet name="Только метаданные внешнего листа" sheetId="4" r:id="r4"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':rels([1,2,3].map(i=>rel('r'+i,'worksheet','worksheets/sheet'+i+'.xml')).join('')+'<Relationship Id="r4" Type="'+off+'/worksheet" Target="https://example.test/do-not-follow" TargetMode="External"/>'),
 'xl/worksheets/sheet1.xml':ws(C,'',merges),'xl/worksheets/sheet2.xml':ws(D,'',merges),'xl/worksheets/sheet3.xml':ws(A,'check')
}
await z('two-sheets.xlsx',wb)
// Empty inert marker; tests reject container metadata, no executable VBA payload.
await z('macro-marker.xlsx',{...wb,'xl/vbaProject.bin':Buffer.from('SYNTHETIC NONEXECUTABLE CONTAINER MARKER')})
await save('broken.xlsx','This intentionally broken file is not a ZIP container.')
const para=t=>'<w:p><w:r><w:t>'+xml(t)+'</w:t></w:r></w:p>'
const tbl=m=>'<w:tbl>'+m.map((line,i)=>'<w:tr>'+(i===0?'<w:trPr><w:tblHeader/></w:trPr>':'')+line.map(v=>'<w:tc>'+para(v)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'
await z('two-tables.docx',{'[Content_Types].xml':types(override('word/document.xml','wordprocessingml.document.main')),'_rels/.rels':rels(rel('r1','officeDocument','word/document.xml')),'word/document.xml':'<w:document xmlns:w="'+w+'"><w:body>'+para('Таблица А')+tbl(A)+para(notes[0])+para('Таблица Б')+tbl(B)+para(notes[1])+'<w:sectPr/></w:body></w:document>'})
await save('clipboard-a.tsv',A.map(line=>line.join('\t')).join('\n'))
await save('clipboard-b.tsv',B.map(line=>line.join('\t')).join('\n'))
const {chromium}=createRequire(import.meta.url)(path.join(os.homedir(),'Library/Application Support/BrowserTests/node_modules/playwright'))
const b=await chromium.launch({headless:true})
try{
const p=await b.newPage({viewport:{width:1200,height:470}})
const style='<style>*{box-sizing:border-box}body{margin:0;color:black;background:white;font:22px Arial} article{padding:18px 35px;width:1200px;height:470px;break-after:page} article:last-child{break-after:auto} h1{font-size:24px;margin:4px 0 18px}table{border-collapse:collapse;width:1090px;}td,th{padding:8px 14px;text-align:left;height:59px;width:25%;border:2px solid #151515;} p{font-size:20px;margin:12px 2px}</style>'
const visible=(letter,rows,foot)=>'<article><h1>Таблица '+letter+'</h1><table>'+rows.map((line,i)=>'<tr>'+line.map(v=>i?'<td>'+xml(v)+'</td>':'<th>'+xml(v)+'</th>').join('')+'</tr>').join('')+'</table><p>'+xml(foot)+'</p></article>'
const a=visible('А',A,notes[0]),bb=visible('Б',B,notes[1])
await p.setContent(style+a+bb+visible('В',[], 'На странице нет таблицы.'))
await p.pdf({path:path.join(where,'three-text.pdf'),width:'1200px',height:'470px',printBackground:true})
await p.setContent(style+a);const aa=await p.screenshot({path:path.join(where,'table-A-flat.png')})
await p.setContent(style+bb);const ba=await p.screenshot({path:path.join(where,'table-B-flat.png')})
const uri=blob=>'data:image/png;base64,'+blob.toString('base64')
await p.setContent('<style>*{box-sizing:border-box}body{margin:0}section{width:1200px;height:470px;break-after:page}section:last-child{break-after:auto}img{display:block}</style><section><img src="'+uri(aa)+'"></section><section><img src="'+uri(ba)+'"></section>')
await p.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())))
await p.pdf({path:path.join(where,'two-scanned.pdf'),width:'1200px',height:'470px',printBackground:true})
const pictures=await p.evaluate(async()=>{
 const [a,b]=document.images,result={}
 for(const k of ['skew','shadow','compression','cropped','two-distinct','upside-down']) {
   const c=document.createElement('canvas'),g=c.getContext('2d');c.width=k==='compression'?860:k==='cropped'?887:1230;c.height=k==='two-distinct'?970:k==='compression'?337:500;g.fillStyle='white';g.fillRect(0,0,c.width,c.height)
   g.save();
   if(k==='skew'){g.translate(20,0);g.rotate(.035)}
   if(k==='upside-down'){g.translate(1200,465);g.rotate(Math.PI)}
   if(k==='compression'){g.scale(.704,.704);g.filter='blur(.7px)'}
   if(k==='cropped')g.translate(-245,0)
   g.drawImage(k==='cropped'?b:a,0,0)
   if(k==='two-distinct')g.drawImage(b,0,470)
   g.restore()
   if(k==='shadow'){
     const grad=g.createLinearGradient(0,0,c.width,c.height)
     grad.addColorStop(0,'rgba(0,0,0,.04)');grad.addColorStop(.42,'rgba(39,34,27,.56)');grad.addColorStop(1,'rgba(0,0,0,.08)')
     g.fillStyle=grad;g.fillRect(0,0,c.width,c.height)
   }
   result[k]=c.toDataURL('image/jpeg',k==='compression'?.26:.88).split(',')[1]
 }return result
})
for(const [n,data] of Object.entries(pictures))await save(n+'.jpg',Buffer.from(data,'base64'))
}finally{await b.close()}
