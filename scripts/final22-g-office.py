"""Recalculate on this Mac in actual LibreOffice Calc. Remove ALL caches in isolated copies; include a changed-input canary."""
import sys,os,re,zipfile,subprocess,json,hashlib,pathlib,xml.etree.ElementTree as E
from decimal import Decimal as D
d=pathlib.Path(sys.argv[1]).resolve(); src=d/'office'; raw=d/'render'/'empty-cache'; dst=d/'render'/'recalced'; pdf=d/'render'/'calc'
for a in [raw,dst,pdf]:a.mkdir(parents=True,exist_ok=True)
q='{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'; base=[str(pathlib.Path('/Applications/LibreOffice.app/Contents/MacOS/soffice')), '-env:UserInstallation='+(d.parent.parent/'tmp'/'g'/'lo-calc').as_uri(),'--headless']; keep={}
for tag,family,change in [('hg','hg',None),('one','one',None),('hg-price','hg',4600000),('one-price','one',6000000)]:
 count=0
 with zipfile.ZipFile(src/(family+'.xlsx')) as a,zipfile.ZipFile(raw/(tag+'.xlsx'),'w',compression=zipfile.ZIP_DEFLATED) as b:
  for k in a.namelist():
   v=a.read(k)
   if re.fullmatch(r'xl/worksheets/sheet\d+.xml',k):
    root=E.fromstring(v)
    for c in root.iter(q+'c'):
     val=c.find(q+'v')
     if c.find(q+'f') is not None and val is not None:c.remove(val);count+=1
     if change and k=='xl/worksheets/sheet2.xml' and c.get('r')==('C4' if family=='hg' else 'C6'):val.text=str(change)
    v=E.tostring(root,encoding='utf-8',xml_declaration=True)
   b.writestr(k,v)
 keep[tag]=count
def run(fmt,out,paths):
 r=subprocess.run(base+['--convert-to',fmt,'--outdir',str(out),*map(str,paths)],capture_output=True,text=True,timeout=180);r.check_returncode();(out/'open.log').write_text(r.stdout+'\n'+r.stderr)
run('xlsx',dst,[raw/(k+'.xlsx') for k in keep]);run('pdf',pdf,[src/'hg.xlsx',src/'one.xlsx'])
def val(z,sheet,addr):
 rt=E.fromstring(z.read('xl/worksheets/sheet%d.xml'%sheet));c=rt.find('.//'+q+'c[@r="'+addr+'"]');assert c is not None,addr
 return (c.findtext(q+'f'),c.findtext(q+'v') or '')
def roundp(x,scale):return D(x).quantize(D(scale),rounding='ROUND_HALF_UP')
def oracle(tag): # independent derivation; no product calculator, pre-registered HG.
 prices=[D(4500000),D(5000000),D(5500000)]
 if tag=='hg-price':prices[0]=D(4600000)
 if tag=='one-price':prices[2]=D(6000000)
 steps=[p/50*(1+rate/100)*D('1.02')+500 for p,rate in zip(prices,map(D,[-6,-8,-6]))]
 chosen=steps[-1:] if tag.startswith('one') else steps
 meter=roundp(sum(map(lambda v:roundp(v,1),chosen))/len(chosen),1)
 return meter,roundp(meter*50/1000,1)*1000
proof={}
for tag,n in keep.items():
 with zipfile.ZipFile(dst/(tag+'.xlsx'))as z:
  xm={k:val(z,7,k) for k in ['B11','B12','B13','B15']};v,m=val(z,9,'B9'),val(z,9,'B6');cap=val(z,9,'B10');meter,total=oracle(tag)
  assert n>0 and m[0]and v[0]and D(m[1])==meter and D(v[1])==total,(tag,v,m,meter,total)
  if tag.startswith('one'):
   assert all(xm[k][0]and xm[k][1]=='' for k in ['B11','B12','B13']) and cap[0]and cap[1]=='',xm
   assert xm['B15'][1]=='Один аналог',xm['B15']
  else:assert D(xm['B13'][1])>0
  proof[tag]=dict(caches_removed=n, recalculated_meter=str(meter),recalculated_total=str(total),V=xm['B13'][1]or None,summary_V=cap[1]or None,statistics_status=xm['B15'][1],returned_sha256=hashlib.sha256((dst/(tag+'.xlsx')).read_bytes()).hexdigest())
out=dict(editor=subprocess.check_output(base+['--version'],text=True).strip(),results=proof);(d/'render'/'calc-reconciliation.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n');print(json.dumps(out,ensure_ascii=False))
