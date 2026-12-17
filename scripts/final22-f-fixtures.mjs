// Writes synthetic input and separate ground truth before application import.
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import {createRequire} from 'node:module'
import JSZip from 'jszip'
const out=path.resolve(process.argv[2]||'artifacts/final22-f/fixtures')
await fs.mkdir(out,{recursive:true})
const grid=[['Класс','Поправка, %','Индекс','Коэф.'],['Линия А','−6,25%','108','0,94'],['Линия Б','0%','100','1,02'],['Линия В','−9…−3%','—',''],['Линия Г','−7%*','104','1,06']]
const groups=[['Класс','Рынок I, %','','Рынок II, %',''],['','Минимум','Максимум','Минимум','Максимум'],['Группа А','-13','-9','-7','-2']]
const scan=[['Класс','Скидка, %','Индекс'],['А','-6,25','108'],['Б','0','100'],['В','-9','104']]
const truth={grid,scan,groups,notes:'* Только для синтетической выборки.',oracle:{selected:'B2',value:-6.25,index:'C2: 108, не 8%',coefficient:'D2: 0,94, не 94%',rightRange:['D3','E3',-7,-2]}}
await fs.writeFile(path.join(out,'truth.json'),JSON.stringify(truth,null,2))
for(const [ext,sep] of [['csv',';'],['tsv','\t'],['txt','\t']])await fs.writeFile(path.join(out,'F-table.'+ext),grid.map(r=>r.join(sep)).join('\n'))
await fs.writeFile(path.join(out,'F-corrupt.xlsx'),'Синтетический поврежденный файл')
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;')
const rel='http://schemas.openxmlformats.org/package/2006/relationships', off='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const zip=async(parts,name)=>{const z=new JSZip();for(const [f,t] of Object.entries(parts))z.file(f,t);await fs.writeFile(path.join(out,name),await z.generateAsync({type:'nodebuffer'}))}
const types=(additional)=>'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+additional+'</Types>'
const relationship=(id,type,target)=>'<Relationship Id="'+id+'" Type="'+off+'/'+type+'" Target="'+target+'"/>'
const rels=x=>'<Relationships xmlns="'+rel+'">'+x+'</Relationships>'
const w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',x='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const para=t=>'<w:p><w:r><w:t>'+safe(t)+'</w:t></w:r></w:p>'
await zip({'[Content_Types].xml':types('<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'),'_rels/.rels':rels(relationship('r1','officeDocument','word/document.xml')),'word/document.xml':'<w:document xmlns:w="'+w+'"><w:body>'+para('Синтетический справочник F')+'<w:tbl>'+grid.map(row=>'<w:tr>'+row.map(t=>'<w:tc>'+para(t)+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'+para(truth.notes)+'<w:sectPr/></w:body></w:document>'},'F-table.docx')
const ws=(rows,merge='')=>'<worksheet xmlns="'+x+'"><sheetData>'+rows.map((row,r)=>'<row r="'+(r+1)+'">'+row.map((v,c)=>'<c r="'+String.fromCharCode(65+c)+(r+1)+'" t="inlineStr"><is><t>'+safe(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData>'+merge+'</worksheet>'
await zip({'[Content_Types].xml':types('<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+[1,2].map(i=>'<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')),'_rels/.rels':rels(relationship('r1','officeDocument','xl/workbook.xml')),'xl/workbook.xml':'<workbook xmlns="'+x+'" xmlns:r="'+off+'"><sheets><sheet name="Основная" sheetId="1" r:id="r1"/><sheet name="Два рынка" sheetId="2" r:id="r2"/></sheets></workbook>','xl/_rels/workbook.xml.rels':rels([1,2].map(i=>relationship('r'+i,'worksheet','worksheets/sheet'+i+'.xml')).join('')),'xl/worksheets/sheet1.xml':ws(grid),'xl/worksheets/sheet2.xml':ws(groups,'<mergeCells count="2"><mergeCell ref="B1:C1"/><mergeCell ref="D1:E1"/></mergeCells>')},'F-table.xlsx')
const {chromium}=createRequire(import.meta.url)(path.join(os.homedir(),'Library/Application Support/BrowserTests/node_modules/playwright'))
const browser=await chromium.launch({headless:true})
try {
 const p=await browser.newPage({viewport:{width:980,height:440},deviceScaleFactor:1})
 const html='<style>*{box-sizing:border-box} body{margin:0;background:white;color:black;font:24px Arial} #s{width:960px;height:430px;padding:30px} table{border-collapse:collapse;background:white} th,td{width:270px;height:58px;border:2px solid black;padding:6px 14px;text-align:left} p{font-size:19px}</style><main id="s"><table>'+scan.map((row,i)=>'<tr>'+row.map(v=>i?'<td>'+safe(v)+'</td>':'<th>'+safe(v)+'</th>').join('')+'</tr>').join('')+'</table><p>* Синтетическая выборка. Все значения условны.</p></main>'
 await p.setContent(html)
 await p.pdf({path:path.join(out,'F-text.pdf'),width:'980px',height:'440px',printBackground:true})
 const straight=await p.screenshot({path:path.join(out,'F-straight.png')})
 await p.setContent('<style>body{margin:0}img{display:block}</style><img src="data:image/png;base64,'+straight.toString('base64')+'">')
 await p.locator('img').evaluate(i=>i.decode())
 await p.pdf({path:path.join(out,'F-scan.pdf'),width:'980px',height:'440px',printBackground:true})
 const variants=await p.evaluate(async()=>{
   const raw=document.images[0],result={}
   for(const kind of ['photo','rotate','crop','two']){
     const c=document.createElement('canvas');c.width=kind==='rotate'?490:1000;c.height=kind==='rotate'?1010:kind==='two'?840:480
     const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height)
     if(kind==='rotate'){g.translate(470,10);g.rotate(Math.PI/2)} else if(kind==='photo'){g.translate(16,8);g.rotate(.024);g.filter='blur(0.6px)'}else if(kind==='crop'){g.translate(-42,0)}
     g.drawImage(raw,0,0);if(kind==='two')g.drawImage(raw,0,400)
     if(kind==='photo'){g.filter='none';let seed=71;for(let j=0;j<3000;j++){seed=seed*16807%2147483647;const a=seed%c.width;seed=seed*16807%2147483647;g.fillStyle='rgba(0,0,0,.12)';g.fillRect(a,seed%c.height,1,1)}}
     result[kind]=c.toDataURL('image/jpeg',.90).split(',')[1]
   }return result
 })
 for(const [k,v] of Object.entries(variants))await fs.writeFile(path.join(out,'F-'+k+'.jpg'),Buffer.from(v,'base64'))
} finally {await browser.close()}
console.log(out)
