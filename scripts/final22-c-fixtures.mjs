import {writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const out=resolve(process.argv[2]||'../evidence/C/fixtures');mkdirSync(out,{recursive:true});
const proof={};
for(const [name,key,pageCount] of [['A1-two-pages.pdf','A1',2],['A2-one-page.pdf','A2',1],['X-two-pages.pdf','X',2]]){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',null,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const kids=[];
 for(let n=1;n<=pageCount;n++){
  const page=objects.length+1,stream=page+1;
  const data=`BT /F1 26 Tf 35 120 Td (SYNTHETIC SIGNER ${key} PAGE ${n}/${pageCount}) Tj ET\n`;
  kids.push(`${page} 0 R`);
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 620 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${stream} 0 R >>`,`<< /Length ${Buffer.byteLength(data)} >>\nstream\n${data}endstream`);
 }
 objects[1]=`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pageCount} >>`;
 let pdf='%PDF-1.4\n', offsets=[];for(const [i,o] of objects.entries()){offsets.push(Buffer.byteLength(pdf));pdf+=`${i+1} 0 obj\n${o}\nendobj\n`;}
 const x=Buffer.byteLength(pdf);pdf+=`xref\n0 ${offsets.length+1}\n0000000000 65535 f \n`+offsets.map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${offsets.length+1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
 const b=Buffer.from(pdf);writeFileSync(resolve(out,name),b,{flag:'wx'});proof[key]={name,pageCount,sha256:createHash('sha256').update(b).digest('hex')};
}
writeFileSync(resolve(out,'expected.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
