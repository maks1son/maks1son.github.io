"""Render only complete measured pairs. Usage: python3 scripts/stability-performance.py DIR."""
import json,sys,math,statistics
from pathlib import Path
src=Path(sys.argv[1])
def read(name):return json.loads((src/(name+'.json')).read_text())
base='206458307d58239df72694aa58be134d647b21dd'
final=(src/'sha').read_text().strip()
assert len(final)==40 and base!=final
labels=['before','after']
gits=[base,final]
builds=[]
rows=[]
def fmt(x):return ('%.2f'%x).replace('.',',')
def emit(title,pair):
 assert len(pair)==2
 vals=[]
 for s in pair:
  if 'intervalP50' in s:
   med,q,worst,n=s['intervalP50'],s['intervalP95'],s['intervalMax'],s['frames']
  else:
   med,q,worst,n=s['median'],s['p95'],s['max'],s.get('count',s.get('n'))
   if s.get('samples'):
    t=sorted(s['samples'])
    assert len(t)==n and statistics.median(t)==med and t[math.ceil(0.95*n)-1]==q and t[-1]==worst
  assert n>=20 and 0<=med<=q<=worst,(title,s)
  vals.append([n,med,q,worst])
 assert vals[0][0]==vals[1][0]
 old,now=vals[0][2],vals[1][2]
 delta='не определено' if not old else ('%+.1f'%((now/old-1)*100)).replace('.',',')+'%'
 verdict='хуже' if now>old else 'лучше' if now<old else 'без изменения'
 strings=[' / '.join(fmt(v) for v in group[1:]) for group in vals]
 rows.append('| '+title+' | '+str(vals[0][0])+' | '+' | '.join(strings)+' | '+delta+' · '+verdict+' |')
def section(heading):
 rows.extend(['','## '+heading,'','| Действие | N на версию | Было: мед. / p95 / max, мс | Стало: мед. / p95 / max, мс | p95 |','|:--|--:|--:|--:|:--|'])
for size,amount,title in [('small',(12,16,120,120,5),'Малый профиль'),('large',(500,1000,10000,20000,50),'Большой профиль')]:
 section(title+' · дела, заказы, события, объявления, аналоги в открываемом деле: '+', '.join(map(str,amount)))
 client=[read('client-'+size+'-'+k+'/perf') for k in labels]
 office=[read('documents-'+size+'-'+k+'/release-'+size) for k in labels]
 ocr=read('ocr-'+size+'/timings')
 assert not ocr['errors'] and not ocr['external'] and len(ocr['samples'])==20
 for pair in [client,office]:
  assert pair[0]['fixtureSha256']==pair[1]['fixtureSha256']
  assert pair[0]['sizes']==pair[1]['sizes']
  for index,record in enumerate(pair):
   assert not record['errors']
   assert tuple(record['sizes'][k] for k in ['cases','orders','events','listings','analogs'])==amount
   if len(builds)<=index:builds.append(record['meta']['build'])
   assert builds[index]==record['meta']['build']
 for index,row in enumerate(client):
  assert row['git']==gits[index] and row['iterations']==24 and row['warm']==4
  assert row['checks']['workload']['originalEventsRetained']==amount[2]
  assert office[index]['ok'] and office[index]['afterReload']==22
  key=['baseline','candidate'][index]
  assert ocr['builds'][key]==builds[index]
  assert ocr['fixture'][key]['listings']['count']==amount[3]
  assert ocr['fixture'][key]['events']==amount[2]
 assert client[1]['checks']['paddedMatches']==1
 for caption,k,v in [
  ('Поиск дела','caseSearch','visible'),('Фильтр состояния дела','caseFilter','visible'),
  ('Открытие карточки','caseOpen','visible'),('Сохранить: до возврата setItem реестра','caseSave','actualCaseWrite'),
  ('Сохранить: до обновления UI','caseSave','visible'),('Поиск объявления','listingSearch','visible'),
  ('Поиск объявления: первая мутация DOM','listingSearch','firstDOM')]:
  emit(caption,[row['results'][k][v] for row in client])
 emit('Изображение: выбор → очередь → видимый результат OCR',[ocr['totals'][k] for k in ('baseline','candidate')])
 emit('Выпуск: клик → получены байты ZIP',[i['download'] for i in office])
 emit('Выпуск: клик → ZIP и запись о выгрузке',[i['durable'] for i in office])
 rows.extend(['','Сохранены все изначальные события в обеих версиях: '+str(amount[2])+'. Сопоставлены контрольные суммы фикстур; 22 из 22 выгрузок на каждую версию найдены после повторного открытия. Выборка в выпуске: три выбранных аналога E01; в открываемой карточке проверки интерфейса — четыре. Нагрузка OCR относится к скорости, а не полноте распознавания.'])
filters=read('filters')
assert [filters['versions'][k] for k in labels] == gits
section('Фильтры предложений · чистая функция, не время до отрисовки')
for f in filters['fixtures']:
 for k,v in f['scenarios'].items():
  name={'areaFloor':'Площадь и этаж','source':'Источник','house':'Дом','period':'Период'}[k]
  emit(str(f['size'])+' · '+name,[v['before'],v['after']])
maps=read('maps/comparison')
assert [row['commit'] for row in read('maps/runs')['starts']]==gits
section('Карта: интервалы между кадрами · три прогона каждой траектории')
for scene in maps['scenes']:
 assert scene['before']['runs']==scene['after']['runs']==3
 emit({'54-dpr1':'54° DPR 1','54-dpr2':'54° DPR 2','68-dense':'68° плотный квартал','68-volga':'68° Волга','city':'2D обзор города'}[scene['id']],[scene[k] for k in labels])
rows.extend(['','Изменённые пиксели на конечных кадрах: '+', '.join(x['id']+': '+str(x['pixels']['changedPixels']) for x in maps['scenes'])+'. Геометрия, холодные повороты и пиксельные сравнения приведены отдельно в исходных данных карты. Не путать длительность отрисовки с интервалом до следующего кадра.'])
meta=client[1]['meta']
header=['# Измерения: старый и новый клиент','',base+' → '+final+'.','',
 'Среда: Node '+meta['node']+', Chromium '+meta['browser']+', '+meta['os']+', '+meta['cpu']+', '+str(meta['cores'])+' логических CPU, программная графика. Это общая виртуальная машина, не Mac и не проверка физического GPU. Нагрузка системы приведена в progress.jsonl.',
 '','Показаны все направления изменения p95, в том числе ухудшения. Это описательная статистика одной серии, а не гарантия ускорения. Нет усечения выбросов. Для интерфейса четыре прогрева, 24 повтора; для выгрузок два прогрева, 20 повторов; для OCR 20 пар в чередующемся порядке без исключения первого запуска. Малый профиль проходит сначала старую сборку, большой — сначала новую (интерфейс и документы).',
 '','Пользовательские задержки измерены от события в реальном интерфейсе до обновления в браузере с двумя кадрами; прокрутка, уход фокуса до клика и запуск Playwright не приравниваются к записи. Возврат localStorage.setItem — синхронное принятие браузером, а не принудительная запись файла на физический диск. Значения проверены повторным чтением и при открытии; оригиналы выпусков проверены по хешам. CPU-фильтры проверены на совпадение результатов. Автоматический сбор вспомогательного индекса интерфейса в этих сериях отключён.']
(src/'PERFORMANCE.md').write_text('\n'.join(header+rows)+'\n')
print('Measured before/after; rows:',sum(1 for line in rows if line.startswith('| ') and not line.startswith('| Действие')))
