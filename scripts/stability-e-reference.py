#!/usr/bin/env python3
"""Independent, synthetic desk calculations for the stability tests.

No product imports. Numeric inputs (including floor/finish/wall tables) are
explicit and reviewed per offer, never inferred from production objects.
Run from the root of the source tree; pass --write only for a new baseline.
"""
from decimal import Decimal as D, ROUND_HALF_UP, getcontext
from pathlib import Path
import json
import sys

getcontext().prec = 50
P = Path(__file__).parent.parent / 'tests/fixtures/stability-e-reference.json'
walls = ['панель', 'кирпич', 'монолит']
finishes = ['простая', 'улучшенная', 'черновая', 'дизайнерская']
# Subject: code, description, address, area, storey, height, finish, wall,
# rooms, trade %, share numerators with common denominator, analog rows.
# Offers: asking price, area, floor, finish, wall, prescribed deltas
# (finish %, wall %, floor %), use in valuation.
CASES = [
  ('E01', 'Обычная квартира; одинаковая площадь, нулевой торг, равные веса', 'ул. Победы, 44', '52', 4, 9, 0, 0, 2, '0', [1], [
    (5200000,'52',2,0,0, 0, 0, 0,True),
    (5314400,'52',5,0,0, 0, 0, 0,True),
    (5122000,'52',3,0,0, 0, 0, 0,True)]),
  ('E02', 'Сотые доли метра, неокруглённые промежуточные значения', 'ул. Юбилейная, 1', '44.37', 2, 9, 0, 1, 2, '-6.2', [1], [
    (4379219,'44.53',1,0,0, 0,4,5,True),
    (4787534,'46.25',3,1,1,-6,0,0,True),
    (4495701,'43.89',9,0,2, 0,-1,4,True)]),
  ('E03', 'Три собственника, знаменатель 7 и независимое округление', 'ул. Свердлова, 15', '73.5', 6, 12, 1, 1, 3, '-7', [1,2,4], [
    (7090000,'70',5,0,1,6,0,0,True),
    (7470000,'75',10,1,0,0,4,0,True),
    (7860000,'77',12,1,1,0,0,4,True)]),
  ('E04', 'Явный ручной ноль и возврат к расчётным +5%', 'ул. Фрунзе, 31', '49.5', 3, 5, 0, 1, 2, '-6', [1], [
    (4910000,'49.5',1,0,1,0,0,5,True),
    (5150000,'51',3,0,1,0,0,0,True),
    (5005000,'50',5,0,0,0,4,4,True)]),
  ('E05', 'Последний этаж: первый, последний и средний у аналогов', 'б-р Орджоникидзе, 13', '62.8', 10, 10, 1, 2, 3, '-5', [1,1], [
    (6805000,'62',1,1,2,0,0,1,True),
    (6480000,'62.8',10,0,1,6,1,0,True),
    (6907200,'63.5',7,1,0,0,5,-4,True)]),
  ('E06', 'Объявление №2 исключено; номера №1, №3 и №4 должны сохраниться', 'ул. Революционная, 7', '41.1', 1, 5, 0, 0, 1, '-6', [1], [
    (4170000,'40',5,0,1,0,-4,-1,True),
    (8000000,'42',1,0,0,0,0,0,False),
    (3950000,'41.1',1,0,0,0,0,0,True),
    (4300000,'44',2,0,0,0,0,-5,True)]),
  ('E07', 'Выпуск, смена реквизитов и исправление с другим торгом и ручной поправкой', 'Приморский бульвар, 42', '57.6', 5, 9, 1, 1, 2, '-6', [1,3], [
    (6001000,'55',2,0,0,6,4,0,True),
    (5950000,'58.6',7,1,1,0,0,0,True),
    (6118000,'60',9,1,2,0,-1,4,True)]),
  ('E08', 'Неполные данные: нет КН, только два аналога, только черновой комплект', 'ул. Гагарина, 18', '34.2', 2, 5, 0, 0, 1, '-7.5', [1], [
    (3625900,'35.5',1,0,0,0,0,5,True),
    (3402020,'33.9',2,0,1,0,-4,0,True)]),
]
def rnd(d, unit='1'):
    return d.quantize(D(unit), rounding=ROUND_HALF_UP)
def quote(d):
    return str(rnd(d, '0.000000000001'))
def scenario(case, change=None):
    code, label, address, area, floor, height, finish, wall, rooms, deal, shares, offers = case
    trade = D('-8.5' if change=='reissue' else deal)
    rows = []
    for no, (price, size, level, finishing, material, df, dw, dl, selected) in enumerate(offers, 1):
        percent_scale = rnd(100 * ((D(size) / D(area)) ** D('0.1') - 1), '0.01')
        manual = {}
        if code=='E04' and no==1 and change!='reset': manual['floorAdj']=0
        if code=='E07' and no==1 and change=='reissue': manual['wallAdj']=-2.35
        changes = [trade,D(df),D(str(manual.get('wallAdj',dw))),D(manual.get('floorAdj',dl)),percent_scale]
        before = D(price) / D(size)
        chain = [before]
        for rate in changes: chain.append(chain[-1] * (100+rate)/100)
        rows.append(dict(index=no,address='Тольятти, ул. Мира, '+str(100*int(code[1:])+no),
                 price=price,area=float(size),floor=level,totalFloors=height,finish=finishes[finishing],
                 wallMaterial=walls[material],selected=selected,manual=manual,
                 rates=list(map(float,changes)),unrounded=list(map(quote,chain)),
                 rubles=[int(rnd(v)) for v in chain],K=sum(abs(v)>D('.001') for v in changes)))
    chosen = [r for r in rows if r['selected']]
    N = len(chosen)
    k = sum(r['K'] for r in chosen)
    summed = D(0)
    for r in chosen:
        numerator, denominator = (k-r['K'], k*(N-1)) if k and N>1 else (1,N)
        weight = D(numerator)/denominator
        summed += r['rubles'][-1] * weight
        r.update(weight=quote(weight),weightFraction=f'{numerator}/{denominator}')
    meter = int(rnd(summed))
    total = int(rnd(meter * D(area), '1E+3'))
    mean = rnd(D(sum(r['rubles'][-1] for r in chosen)) / N)
    sd = rnd((sum((r['rubles'][-1]-mean)**2 for r in chosen)/max(1,N-1)).sqrt())
    parts = []
    for x in shares:
        nominal = D(total)*x/sum(shares)
        parts.append(dict(num=x,den=sum(shares),nominal=int(rnd(nominal)),rounded=int(rnd(nominal,'1E+3'))))
    return dict(code=code,description=label,address='Тольятти, '+address, area=float(area),floor=floor,
                totalFloors=height,rooms=rooms,finish=finishes[finish],wallMaterial=walls[wall],
                trade=float(trade),offers=rows,weighted=quote(summed),meter=meter,total=total,
                mean=int(mean),sigma=int(sd),cv=quote(sd/mean),shares=parts,draft=code=='E08')
data = [scenario(c) for c in CASES]
data[3]['reset']=scenario(CASES[3], 'reset')
data[6]['reissue']=scenario(CASES[6], 'reissue')
s = json.dumps(data, ensure_ascii=False, indent=2)+'\n'
if sys.argv[1:] == ['--write']:
    P.parent.mkdir(exist_ok=True)
    P.write_text(s, encoding='utf-8')
else:
    if P.read_text(encoding='utf-8') != s: raise SystemExit('Reference does not match independent worksheet')
for row in [*data, data[3]['reset'], data[6]['reissue']]:
    print(row['code'], row['trade'], row['weighted'], row['meter'], row['total'], row['shares'])
