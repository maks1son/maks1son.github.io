#!/usr/bin/env python3
"""Compare rounded Word and Excel output with pre-registered rational answers.

Use --ooxml-only before editor conversions, or --centres-only on the reproduced
baseline. Neither flag is used for final acceptance.
"""
import json
import hashlib
import re
import sys
import math
import zipfile
from pathlib import Path
from lxml import etree as ET
from openpyxl import load_workbook

root=Path(sys.argv[1]).resolve()
source=Path(__file__).parent.parent/'tests/fixtures/stability-e-halfway.json'
frozen=json.loads(source.read_text())
data=json.loads((root/'stability-e-halfway.json').read_text())
def sha(b):return hashlib.sha256(b).hexdigest()
assert data['referenceSha256']==sha(source.read_bytes())
records={r['code']:r for r in data['cases']}
assert set(records)=={f['code']for f in frozen}
only='--ooxml-only'in sys.argv
centres='--centres-only'in sys.argv
nominal_only='--nominal-only'in sys.argv
issues=[]
results=[]
def check(key,actual,expected,tol=None):
    row['checks']+=1
    if tol is not None:
        ok=isinstance(actual,(int,float)) and math.isclose(actual,expected,rel_tol=0,abs_tol=tol)
    else:ok=actual==expected
    if not ok:issues.append(dict(case=code,kind=kind,key=key,actual=actual,expected=expected))
def norm(x):return re.sub(r'\s','',str(x))
def plain(p):return norm(''.join(n.text or ''for n in p.iter('{*}t')))
def word(f):
    path=root/'office'/(code+'.docx')
    check('sha256',sha(path.read_bytes()),records[code]['docx'])
    with zipfile.ZipFile(path) as z:
        check('CRC',z.testzip(),None)
        doc=ET.fromstring(z.read('word/document.xml'))
        tables=[[[plain(c)for c in r.findall('./{*}tc')]for r in tab.findall('./{*}tr')]for tab in doc.findall('.//{*}tbl')]
        meter=int(tables[19][42][2])
        total=int(tables[19][43][2].split('Округленно')[-1])
        check('meter',meter,f['meter']);check('total',total,f['total'])
        check('readable amount',str(f['total']) in plain(doc),True)
        for i,offer in enumerate(f['offers']):
            check('primary.'+str(i),tables[15][1+i][7],str(offer['rubles'][0]))
            for r,expected in zip([3,5,20,23,29,32],offer['rubles'],strict=True):
                check(str((i,r)),tables[19][r][i-len(f['offers'])],str(expected))
        shares=[int(tables[22][6][i+1])for i in range(len(f['shares']))]
        for i,part in enumerate(f['shares']):check('share.'+str(i),shares[i],part['rounded'])
        for i,part in enumerate(f['shares']):
            if 'nominal' in part:
                for r in [3,5]:check('nominal.'+str((i,r)),int(tables[22][r][i+1]),part['nominal'])
        row[kind]=dict(meter=meter,total=total,shares=shares)
def book(f):
    path=root/('office'if kind=='Excel'else'recalculated')/(code+'.xlsx')
    if kind=='Excel':check('sha256',sha(path.read_bytes()),records[code]['xlsx'])
    cache=load_workbook(path,data_only=True)
    parsed=load_workbook(path,data_only=False)
    check('sheets',len(cache.worksheets),7)
    values={}
    for i,ws in enumerate(parsed.worksheets):
        saved=cache.worksheets[i]
        for cells in ws:
            for c in cells:
                if c.data_type=='f':
                    target=saved[c.coordinate]
                    check('formula result '+str((i,c.coordinate)),target.data_type!='e'and target.value is not None,True)
                    values[(i,c.coordinate)]=target.value
    primary=cache.worksheets[0]
    totals=cache.worksheets[6]
    meter=primary['B29'].value
    total=primary['B31'].value
    shares=[primary.cell(34+i,5).value for i in range(len(f['shares']))]
    row[kind]=dict(meter=meter,total=total,shares=shares,formulaCount=len(values))
    check('meter',meter,f['meter']);check('total',total,f['total'])
    check('linked.meter',totals['C4'].value,f['meter']);check('linked.total',totals['C6'].value,f['total'])
    for i,offer in enumerate(f['offers']):
        check('adjusted.'+str(i),primary.cell(24,i+3).value,offer['rubles'][-1])
        check('K.'+str(i),primary.cell(25,i+3).value,offer['K'])
    for i,part in enumerate(f['shares']):
        check('share.'+str(i),shares[i],part['rounded'])
        check('linked.share.'+str(i),totals.cell(9+i,6).value,part['rounded'])
        if 'nominal'in part:check('nominal.'+str(i),totals.cell(9+i,5).value,part['nominal'])
    return values
for f in frozen:
    code=f['code']
    if centres and '-' in code:continue
    if nominal_only and not code.startswith('H7'):continue
    row=dict(code=code,checks=0)
    kind='Word';word(f)
    kind='Excel';cached=book(f)
    if not only:
        kind='Calc';fresh=book(f)
        check('formulaKeys',set(cached)==set(fresh),True)
        for key,value in cached.items():
            check('cache.'+str(key),fresh.get(key),value,1e-6 if isinstance(value,(int,float))else None)
    row['differences']=sum(issue['case']==code for issue in issues)
    print(code,row['checks'],row['differences'])
    results.append(row)
report=dict(build=data['build'],referenceSha256=data['referenceSha256'],ooxmlOnly=only,centresOnly=centres,nominalOnly=nominal_only,
            checks=sum(row['checks']for row in results),results=results,issues=issues)
if not only:report['office']=json.loads((root/'libreoffice.json').read_text())
out=root/('boundary-ooxml.json' if only else 'boundary-audit.json')
out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
if issues:
    print('Discrepancies:',len(issues))
    for i in issues[:8]:print(i)
    raise SystemExit(1)
print('Verified',report['checks'],'observations.')
