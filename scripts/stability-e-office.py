#!/usr/bin/env python3
"""Independent reconciliation of the pre-registered synthetic cases with Office.

--xml-only checks OOXML (including formula caches); the default also requires
real Calc rewrites from cache-free copies, a canary, and rendered Writer/Calc PDFs.
"""
import json
import re
import sys
import hashlib
import zipfile
import math
from io import BytesIO
from PIL import Image,ImageChops,ImageStat
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path
from lxml import etree as ET
from openpyxl import load_workbook
from openpyxl.utils import get_column_letter

root=Path(sys.argv[1]).resolve()
xml_only='--xml-only' in sys.argv
base=Path(__file__).parent.parent
inputs=base/'tests/fixtures/stability-e-reference.json'
records=json.loads((root/'stability-e.json').read_text())
worksheet=json.loads(inputs.read_text())
fs={f['code']:f for f in worksheet}
fs['E07R']=fs['E07']['reissue']
manifest={j['tag']:j for j in records['journeys']}
if set(manifest)!=set(fs):raise ValueError('All eight cases and E07R are required')
def sha(b):return hashlib.sha256(b).hexdigest()
if sha(inputs.read_bytes())!=records['referenceSha256']:raise ValueError('Fixture changed since the UI run')
def text(c):return ''.join(p.text or '' for p in c.iter('{*}t'))
def norm(s):return re.sub(r'\s|\u200b','',str(s)).replace('−','-')
def num(s):
    try:return float(norm(s).replace('%','').replace(',','.'))
    except (ValueError,TypeError):return None
def issue(name,actual,expected):
    issues.append(dict(tag=tag,phase=phase,field=name,actual=str(actual)[:100],expected=str(expected)[:100]))
def eq(name,x,y,tolerance=None):
    stats['checks']+=1
    if tolerance is not None:
        if num(x) is None or not math.isclose(num(x),float(y),rel_tol=0,abs_tol=tolerance):issue(name,x,y)
    elif x!=y:issue(name,x,y)
def must(name,condition):eq(name,bool(condition),True)
def reference_label(image):
    # The only variable content in a card is its text. A full-frame mean would
    # incorrectly accept the same background with a different case number.
    return image.convert("L").crop((63,160,340,212))
def photo_proof(z,images):
    refs={path.name:reference_label(Image.open(path)) for path in (root/'inputs').glob('*.jpg')}
    eq('Число исходных фотокарточек',len(refs),10)
    matches=[]
    for j in range(1,len(images)+1):
        key='word/media/rusocenka_photo_'+str(j)+'.jpeg'
        candidate=reference_label(Image.open(BytesIO(z.read(key))))
        scores=sorted((ImageStat.Stat(ImageChops.difference(candidate,ref)).mean[0],name)for name,ref in refs.items())
        error,name=scores[0]
        must('Подпись фото №'+str(j),error<5 and error<scores[1][0])
        matches.append(name)
    for record in images:
        eq('Контроль оригинала '+record['name'],sha((root/'inputs'/record['name']).read_bytes()),record['hash'])
    eq('Принадлежность снимков',sorted(matches),sorted(item['name']for item in images))
    stats['photoOrder']=matches
def document(path,f):
    data=path.read_bytes()
    eq('SHA-256 DOCX',sha(data),manifest[tag]['hashes']['word'])
    with zipfile.ZipFile(path) as z:
        eq('CRC32 DOCX',z.testzip(),None)
        doc=ET.fromstring(z.read('word/document.xml'))
        body=norm(text(doc))
        headers=''.join(text(ET.fromstring(z.read(name)))for name in z.namelist()if re.fullmatch(r'word/(header|footer)\d+.xml',name))
        eq('Статус в колонтитулах','ПРОЕКТ (ЧЕРНОВИК)' in headers,f['draft'])
        cover=norm(" ".join(text(p) for p in doc.findall('./{*}body/{*}p')[:20]))
        eq('Титульный лист: черновик', 'ПРОЕКТ(ЧЕРНОВИК)' in cover,f['draft'])
        eq('Фактические номера PAGEREF не подменены номерами образца',len(re.findall(
            r'<w:instrText[^>]*>\s*PAGEREF\s+_Toc\d+[^<]*</w:instrText>.*?<w:t\b[^>]*>…</w:t>',
            z.read('word/document.xml').decode('utf-8'),re.S)),49)
        primary=doc.findall('.//{*}tbl')[15]
        eq('Цельные строки первичной выборки',len(primary.findall('.//{*}cantSplit')),len(f['offers'])+1)
        eq('Повтор заголовка выборки',len(primary.findall('.//{*}tblHeader')),1)
        k=sum(o['K'] for o in chosen)
        must('Суммарное число поправок','ΣK='+str(k)+'.' in body)
        must('Применённая ветка весов',('Вес=(ΣK-Kᵢ)/(ΣK×(N-1))' if k else 'Вес=1/'+str(len(chosen))) in body)
        for claim in ['20%-йуровень','суммированияабсолютныхзначений','телефонногоразговора','даннаяинформацияявляетсядостоверной']:
            must('Нет чужого утверждения: '+claim,claim not in body)
        shots=sum(x['kind']=='analog_screenshot' for x in manifest[tag]['files'])
        must('Наличие снимков объявлений',('Количествоприложенныхснимковобъявлений:'+str(shots)+'.' if shots else 'Снимкиобъявленийнеприложены.') in body)
        tables=[[[text(c)for c in row.findall('./{*}tc')]for row in t.findall('./{*}tr')]for t in doc.findall('.//{*}tbl')]
        eq('Номер отчёта',norm(tables[3][6][1]),'№'+report)
        eq('Дата',norm(tables[3][2][1]),'16.12.2026г.')
        eq('Заказчик',tables[6][1][-1],'Учебный клиент '+f['code'])
        eq('Паспорт не введён',tables[6][2][-1],'Не указаны')
        eq('Регистрация не введена',tables[6][3][-1],'Не указан')
        eq('Основание не введено',tables[13][4][-1],'Не указаны')
        eq('Ограничения не введены',tables[13][5][-1],'Сведения не указаны')
        eq('Адрес',tables[11][1][-1],f['address'])
        eq('Площадь объекта 14',num(tables[14][4][-1]),f['area'])
        speaker=tables[7][1][1].split()
        must('Подписант определён',len(speaker)>=3)
        signature=norm(speaker[1][0]+'.'+speaker[2][0]+'.'+speaker[0])
        must('Подпись соответствует таблице 7',any('Оценщик' in text(p) and signature in norm(text(p))for p in doc.findall('.//{*}p')))
        for label in ('УчебныйполискомпанииРО-','Учебноеобъединениеоценки—','Учебныйобзор,редакция'):
            must('Редакция реквизитов '+label,label+edition in body and label+other not in body)
        for key in ('19/0826-2','63:00:0000000:9001','Новосадовая,д.1,кв.49','ИвановаЕленаИвановна'):
            must('Нет реквизитов исходного примера: '+key,key not in body)
        for old in worksheet:
            if old['code']!=f['code']:
                must('Нет данных '+old['code'],norm(old['address']) not in body and
                     ('Учебныйклиент'+old['code']) not in body and ('Учебныйсобственник'+old['code']) not in body)
                for offer in old['offers']:
                    must('Нет объявления '+old['code']+'/'+str(offer['index']),norm(offer['address']) not in body)
        for wording in ['всеобъекты-аналогиобеспеченыбалконом','соответствуетсостоянию«хорошее»длявсехобъектов-аналогов']:
            must('Нет вымышленного описания',wording not in body)
        for a,row in zip(f['offers'],tables[15][1:],strict=True):
            for col,val in [(0,a['index']),(5,a['area']),(6,a['price']),(7,a['rubles'][0])]:
                eq('Первичная выборка №'+str(a['index'])+':'+str(col),num(row[col]),val)
            eq('Адрес предложения',row[3],a['address'])
        for idx,start in [(18,3),(19,3),(20,2),(21,1)]:
            eq('Номера таблица '+str(idx),[int(re.search(r'\d+',x).group())for x in tables[idx][0][start:]],ordinals)
        for ix,row,col in [(18,9,2),(19,2,2),(19,30,2),(20,1,1)]:
            eq('Площадь объекта '+str((ix,row)),num(tables[ix][row][col]),f['area'])
        for j,a in enumerate(chosen):
            label='№'+str(a['index'])+' '
            c=j-len(chosen)
            eq(label+'адрес',tables[18][6][c],a['address'])
            for ix,row,expected in [(18,9,a['area']),(18,14,a['price']),(19,1,a['price']),(19,2,a['area']),
                    (19,30,a['area']),(19,40,a['K']),(20,1,a['area']),(20,3,a['rates'][-1]),(21,1,a['rubles'][-1])]:
                eq(label+'ячейка '+str((ix,row)),num(tables[ix][row][c]),expected)
            for row,rate in zip((4,19,22,28,31),a['rates'],strict=True):
                eq(label+'ставка '+str(row),num(tables[19][row][c]),rate)
            for row,value in zip((3,5,20,23,29,32),a['rubles'],strict=True):
                eq(label+'после '+str(row),num(tables[19][row][c]),value)
            eq(label+'вес, 4 знака',tables[19][41][c],a['weight'],.00005000001)
        eq('Цена 1 м²',num(tables[19][42][2]),f['meter'])
        raw=D(str(f['area']))*f['meter']
        eq('Итог до и после округления',norm(tables[19][43][2]),str(int(raw.quantize(D('1'),rounding=ROUND_HALF_UP)))+'Округленно'+str(f['total']))
        eq('Среднее',num(tables[21][2][1]),f['mean'])
        eq('СКО',num(tables[21][3][1]),f['sigma'])
        eq('Коэффициент вариации',tables[21][4][1],float(f['cv'])*100,.005001)
        for j,part in enumerate(f['shares'],1):
            eq('Доля '+str(j),tables[22][2][j],str(part['num'])+'/'+str(part['den']))
            for row,key in [(3,'nominal'),(5,'nominal'),(6,'rounded')]:
                eq('Стоимость доли '+str(j)+' '+str(row),num(tables[22][row][j]),part[key])
        media={sha(z.read(name)):name for name in z.namelist()if name.startswith('word/media/') and not name.endswith('/')}
        images=[x for x in manifest[tag]['files']if x['kind']=='photo']
        captions=[int(m)for m in re.findall(r'Фото\s*№\s*(\d+)',text(doc))]
        eq('Нумерация фото',captions,list(range(1,len(images)+1)))
        photo_proof(z,images)
        for file in manifest[tag]['files']:
            label='Приложение '+file['name']
            if file['kind']=='document':
                must(label,norm(file['name'])in body)
            elif file['kind']!='photo':
                must(label+' (исходный SHA)',file['hash'] in media)
            if file['kind']=='map':must(label+' (план)','План,предоставленныйоценщиком'in body)
            if file['kind']=='analog_screenshot':must(label+' (имя снимка)',norm(file['name'])in body)
        if not any(f['kind']=='map'for f in manifest[tag]['files']):
            must('Нет карты из чужого дела','картанеприложена'in body and 'word/media/image4.png' not in z.namelist())
        stats['tables']=len(tables)
        stats['photos']=len(images)
        return ' '.join(speaker)
def spreadsheet(path,f,appraiser):
    original=phase=='xlsx'
    if original:eq('SHA-256 XLSX',sha(path.read_bytes()),manifest[tag]['hashes']['excel'])
    cache=load_workbook(path,data_only=True)
    parsed=load_workbook(path,data_only=False)
    eq('Число листов',len(cache.worksheets),7)
    values={}
    for i,ws in enumerate(parsed.worksheets):
        data=cache.worksheets[i]
        eq('Статус '+ws.title,'ПРОЕКТ (ЧЕРНОВИК)' in str(data['A1'].value),f['draft'])
        for row in ws:
            for c in row:
                if c.data_type=='f':
                    result=data[c.coordinate]
                    must('Вычисленная формула '+ws.title+'!'+c.coordinate,result.data_type!='e' and result.value is not None)
                    values[(i,c.coordinate)]=result.value
    stats[phase+'FormulaCount']=len(values)
    book,primary,summary,obj,offers,adjustments,totals=cache.worksheets
    eq('Дата оценки',book['B4'].value.isoformat()[:10],'2026-12-16')
    eq('КН',book['B3'].value,'—' if f['draft']else '63:09:0102030:'+str(9099+int(f['code'][1:])))
    eq('Номер',summary['B3'].value,report)
    eq('Оценщик',summary['B6'].value,appraiser)
    eq('Заказчик',summary['B7'].value,'Учебный клиент '+f['code'])
    eq('Адрес',obj['B5'].value,f['address'])
    eq('Площадь',obj['B11'].value,f['area'])
    for row,key in [(14,'rooms'),(15,'floor'),(16,'totalFloors'),(18,'wallMaterial'),(20,'finish')]:
        eq('Объект '+key,obj.cell(row,2).value,f[key])
    for cell,val in [('B5',f['area']),('B8',f['trade']/100),('B29',f['meter']),('B30',f['cv']),('B31',f['total'])]:
        eq(cell,book[cell].value,val,1e-8)
    for i,a in enumerate(f['offers'],4):
        for col,val in [(1,a['index']),(4,a['area']),(6,a['price']),(7,a['unrounded'][0])]:eq('Выборка '+str((i,col)),primary.cell(i,col).value,val,1e-7)
        eq('Включение',primary.cell(i,2).value,'В расчёте' if a['selected']else 'Первичная')
        eq('Адрес',primary.cell(i,3).value,a['address'])
    for j,a in enumerate(chosen):
        col=get_column_letter(3+j)
        eq(col+'10',book[col+'10'].value,'Аналог №'+str(a['index']))
        eq(col+'11',book[col+'11'].value,a['address'])
        for row,val in [(12,a['price']),(13,a['area']),(24,a['rubles'][5]),(25,a['K']),(26,a['weight']),
                         (27,float(a['weight'])*a['rubles'][5]),(28,(a['area']/f['area'])**.1-1)]:
            eq(col+str(row),book[col+str(row)].value,val,1e-7)
        for i,rate in enumerate(a['rates']):
            eq(col+' поправка '+str(i),book[col+str(15+i*2)].value,rate/100,1e-10)
            eq(col+' до '+str(i),book[col+str(14+i*2)].value,a['unrounded'][i],1e-7)
            row=4+j*5+i
            key=['trade','finishAdj','wallAdj','floorAdj','areaAdj'][i]
            eq('Источники №',adjustments.cell(row,1).value,a['index'])
            eq('Источники '+key,'Вручную'in adjustments.cell(row,4).value,key in a['manual'])
            eq('Поправки ставка',adjustments.cell(row,3).value,rate/100,1e-10)
            eq('Поправки до',adjustments.cell(row,6).value,a['unrounded'][i],1e-7)
            eq('Поправки после',adjustments.cell(row,7).value,a['unrounded'][i+1] if i<4 else a['rubles'][5],1e-7)
        eq('Аналоги №',offers.cell(4+j,1).value,a['index'])
        for k,value in [(3,a['price']),(4,a['area']),(5,a['unrounded'][0]),(6,a['rubles'][5]),(7,a['weight'])]:
            eq('Аналоги '+str((j,k)),offers.cell(4+j,k).value,value,1e-7)
    for row,val in [(3,len(chosen)),(4,f['meter']),(5,f['cv']),(6,f['total'])]:eq('Итоги '+str(row),totals.cell(row,3).value,val,1e-8)
    for i,part in enumerate(f['shares']):
        for k,v in [(2,part['num']),(3,part['den']),(4,part['num']/part['den']),(5,part['rounded'])]:
            eq('Доля '+str((i,k)),book.cell(34+i,k).value,v,1e-8)
        for k,v in [(2,part['num']),(3,part['den']),(4,part['num']/part['den']),(5,part['nominal']),(6,part['rounded'])]:
            eq('Итоги доля '+str((i,k)),totals.cell(9+i,k).value,v,1e-8)
    return values
def rendered(file,kind):
    import fitz
    with fitz.open(file) as pdf:
        pages=[page.get_text() for page in pdf]
        stats[kind+'Pages']=len(pages)
        stats[kind+'SparsePages']=[i for i,text in enumerate(pages,1) if len(norm(text))<90]
        must(kind+' документ открывается',len(pages)>0 and all(p.strip()for p in pages))
        must(kind+' нет ошибок расчётов',not re.search(r'#{3,}|#(?:REF!|VALUE!|N/A|DIV/0!|NAME\?|ССЫЛКА!|ЗНАЧ!|ДЕЛ/0!)',' '.join(pages)))
        if kind=='calc':
            must('Calc: размер итога выведен',str(f['total'])in norm(''.join(pages)).replace(',',''))
            must('Calc: цена за м² выведена',str(f['meter'])in norm(''.join(pages)).replace(',',''))
        else:
            title=norm(pdf[0].get_text("text",sort=True))
            eq('Writer: видимый статус титульного листа','ЧЕРНОВИК' in title,f['draft'])
            must('Writer: видимый номер и точная площадь',report in title and
                str(f['area']).replace('.',',')+'кв.м.' in title)
            must('Writer: итог в документе',str(f['total']) in norm(" ".join(pages)))
            sparse=[i for i in stats['writerSparsePages'] if not pdf[i-1].get_image_info()]
            eq('Writer: нет почти пустых страниц без изображений',sparse,[])
        # Count boxes crossing physical page boundaries; this does not prove
        # absence of cropping inside a table cell. Inspect rasterized pages too.
        outside=[]
        for i,page in enumerate(pdf,1):
            for x1,y1,x2,y2,word,*_ in page.get_text('words'):
                if x1 < -1 or y1 < -1 or x2>page.rect.width+1 or y2>page.rect.height+1:outside.append(i)
        stats[kind+'OutsidePage']=sorted(set(outside))
        must(kind+' физические границы',not outside)
issues=[]
results=[]
for tag,f in fs.items():
    phase='docx'
    stats={'tag':tag,'checks':0}
    chosen=[o for o in f['offers'] if o['selected']]
    ordinals=[o['index']for o in chosen]
    report='С-207-2' if tag=='E07R' else 'С-'+str(200+int(f['code'][1:]))
    edition,other=('Б','А')if tag=='E07R'else('А','Б')
    speaker=document(root/'office'/(tag+'.docx'),f)
    phase='xlsx'
    cached=spreadsheet(root/'office'/(tag+'.xlsx'),f,speaker)
    if not xml_only:
        phase='calc'
        revised=spreadsheet(root/'recalculated'/(tag+'.xlsx'),f,speaker)
        must('Координаты формул не изменились',set(cached)==set(revised))
        for key,x in cached.items():
            eq('Пересчёт '+str(key),revised.get(key),x,1e-6 if isinstance(x,(int,float)) else None)
        for kind in ['writer','calc']:
            phase=kind+'-pdf'
            rendered(root/kind/(tag+'.pdf'),kind)
    stats['differences']=sum(1 for issue_ in issues if issue_['tag']==tag)
    results.append(stats)
    print(tag,'checks',stats['checks'],'differences',stats['differences'])
if not xml_only:
    tag='E01-CANARY'
    phase='calc'
    stats={'tag':tag,'checks':0}
    ws=load_workbook(root/'recalculated'/(tag+'.xlsx'),data_only=True).worksheets[0]
    # 100000,102200,98500 -> 90000,91980,88650. Mean 90210 × 52, to 1000.
    for cell,x in [('B8',-.1),('C24',90000),('D24',91980),('E24',88650),('B29',90210),('B31',4691000)]:
        eq('Контроль изменения торга '+cell,ws[cell].value,x,1e-8)
    results.append(stats)
summary={'referenceSha256':sha(inputs.read_bytes()),'build':records['build'],'xmlOnly':xml_only,
         'results':results,'checks':sum(s['checks']for s in results),'issues':issues}
if not xml_only:summary['office']=json.loads((root/'libreoffice.json').read_text())
(root/('office-xml.json' if xml_only else 'office-audit.json')).write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
if issues:
    print('Issues:',len(issues))
    for row in issues[:8]:print(row)
    raise SystemExit(1)
print('Verified',summary['checks'],'observations.')
