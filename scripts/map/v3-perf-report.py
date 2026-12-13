"""Audit paired per-frame logs and write a compact Russian table + CSV."""
import argparse
import csv
import gzip
import json
from pathlib import Path
from statistics import median


def verify(row,path):
    with gzip.open(path,'rt',encoding='utf8') as src: raw=json.load(src)
    if row['requestedMs']!=20000 or len(row['perSecond'])!=20:
        raise ValueError(f'not a 20-second trace: {path}')
    if not len(raw)==row['drawMs']['samples']==row['intervalMs']['samples']+1:
        raise ValueError(f'missing frames: {path}')
    if row['after']!=row['settled']['camera'] or row['angleErr']>.1:
        raise ValueError(f'drift: {path}')
    if any(b[0]<=a[0] or b[3]<=a[3] for a,b in zip(raw,raw[1:])):
        raise ValueError(f'duplicated or reversed sample: {path}')
    if abs(row['fps']-(len(raw)-1)*1000/(raw[-1][0]-raw[0][0]))>.02:
        raise ValueError(f'cadence mismatch: {path}')
    if row['medianFps']!=median(row['perSecond']):
        raise ValueError(f'median mismatch: {path}')
    if sum(row['raster'].values())!=len(raw):
        raise ValueError(f'incomplete backbuffer stats: {path}')


def values(row):
    frame=row['intervalMs']; wait=row['inputToDrawMs']
    return [row['fps'],row['medianFps'],frame['p50'],frame['p95'],frame['max'],wait['p50'],wait['p95']]


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pair',type=Path)
    parser.add_argument('--out',type=Path,required=True)
    opts=parser.parse_args()
    opts.out.mkdir(exist_ok=True,parents=True)
    data={v:json.loads((opts.pair/v/'summary.json').read_text(encoding='utf8')) for v in ['v2','v3']}
    for field in ['browser','platform','viewport','flags','seconds','seed','scene']:
        if data['v2'][field]!=data['v3'][field]:
            raise ValueError(f'different settings: {field}')
    captions=['FPS ср.','FPS мед.','p50, мс','p95, мс','max, мс','Ввод p50','Ввод p95']
    text=['# Карта Тольятти · 72 прохода по 20 секунд','',
      'В каждой ячейке **v2 → v3**. FPS ср. — эффективная частота завершённых кадров, '
      'FPS мед. — медиана 20 односекундных интервалов. p50, p95 и max — интервалы между '
      'завершёнными кадрами в мс. Ввод — время от первого ещё не обработанного события '
      'до окончания команды отрисовки или сдвига, в мс. Это не время до свечения пикселя.',
      '', 'Один стенд: '+data['v3']['platform']+', Chromium '+data['v3']['browser']+
      ', 1440 × 900 CSS-px, без аппаратного GPU. Не физический Mac. Порядок v2/v3 '
      'меняется после каждого блока из трёх жестов. Каждое движение начинается '
      'заново от ул. Победы, 44; масштабы и конечные камеры совпадают.', '']
    rows=[['DPR','Точек','Вид','Жест','Версия',*captions,'Кадров','Худшая секунда','JS p50','JS p95']]
    for dpr in [1,2]:
        for mode in ['2D','3D']:
            text+=[f'## {mode} · DPR {dpr}','','| Точек | Жест | '+' | '.join(captions)+' |',
                   '| ---: | :--- | '+' ---: |'*len(captions)]
            for count in [100,1000,10000]:
                for kind,name in [('turn','Поворот'),('zoom','Зум'),('pan','Сдвиг')]:
                    key=f'{dpr}-{count}-{mode}-{kind}'
                    pair=[]
                    for v in ['v2','v3']:
                        row=data[v]['matrix'][key]
                        verify(row,opts.pair/v/(key+'.json.gz'))
                        cells=values(row)
                        pair.append(cells)
                        rows.append([dpr,count,mode,name,v,*cells,row['drawMs']['samples'],
                                     min(row['perSecond']),row['drawMs']['p50'],row['drawMs']['p95']])
                    fmt=lambda x:f'{x:.1f}'.replace('.',',')
                    cells=[fmt(a)+' → '+fmt(b) for a,b in zip(*pair)]
                    text.append(f'| {count:,} | {name} | '.replace(',',' ')+' | '.join(cells)+' |')
            text.append('')
    (opts.out/'map-v3-frame-matrix.md').write_text('\n'.join(text)+'\n',encoding='utf8')
    with (opts.out/'map-v3-frame-matrix.csv').open('w',encoding='utf-8-sig',newline='') as f:
        csv.writer(f,delimiter=';').writerows([[str(x).replace('.',',') if isinstance(x,float) else x
                                               for x in row] for row in rows])
    for version,release in data.items():
        for mode in ['2D','3D']:
            items=[v['fps'] for k,v in release['matrix'].items() if f'-{mode}-' in k]
            print(version,mode,'median/min/max',median(items),min(items),max(items),
                  'target met',sum(x>=(60 if mode=='2D' else 30) for x in items),'/',len(items))


if __name__=='__main__':
    main()
