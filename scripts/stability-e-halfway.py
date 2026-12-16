#!/usr/bin/env python3
"""Independent exact-arithmetic boundary examples. No product imports."""
from fractions import Fraction as Q
import sys
import json
from pathlib import Path
out=Path(__file__).parent.parent/'tests/fixtures/stability-e-halfway.json'
# Code, target boundary, area (all offers equal), three asking prices,
# (trade, finish, wall, floor, area) and perturbations of the offers in rubles.
def same(trade):return [[trade,0,0,0,0] for i in range(3)]
inputs=[
 ('H1','Итог: 34,3 × 85000 = 2915500', '34.3',[2881200,2915500,2949800],same(0),[34,34,34]),
 ('H2','Доли: 3003000 × 3/22 и 19/22', '39',[2964000,3003000,3042000],same(0),[1014]*3),
 ('H3','Веса: (116694 × 7 + 102166 × 6 + 109828 × 7)/20 = 109932,5', '55',
    [6436501,5366837,6057793],[[-6,2,4,0,0],[-6,2,4,5,0],[-6,2,4,0,0]],[55,0,0]),
 ('H4','Торг: 2967550 / 33 × 0,99 = 89026,5','33',[2967550,2967566,2967533],same(-1),[1,0,0]),
 ('H5','Исходный метр: 2822083 / 33,2 = 85002,5','33.2',[2822083,2822100,2822066],same(0),[1,0,0]),
 ('H6','Веса: (90650 × 7 + 102052 × 6 + 116524 × 7)/20 = 103126,5', '55',
    [4999990,5360849,6427124],[[-6,2,4,0,0],[-6,2,4,5,0],[-6,2,4,0,0]],[55,0,0]),
 ('H7','Номиналы долей: 3001000 × 23/80 и 57/80', '40',[2961000,3001000,3041000],same(0),[1000]*3)]
def rounded(n):return (n+Q(1,2))//1
def thousands(n):return rounded(Q(n)/1000)*1000
rows=[]
for code,why,size,prices,rates,change in inputs:
    area=Q(size)
    for sign,label in [(-1,'-LOW'),(0,''),(1,'-HIGH')]:
        offers=[]
        for i,correct in enumerate(rates):
            asking=prices[i]+sign*change[i]
            value=asking/area
            exact=[str(value)]
            rubles=[rounded(value)]
            for rate in correct:
                value*=Q(100+rate,100)
                exact.append(str(value))
                rubles.append(rounded(value))
            offers.append(dict(price=asking,rates=correct,exact=exact,rubles=rubles,K=sum(r!=0 for r in correct)))
        totalK=sum(o['K']for o in offers)
        weighted=Q(0)
        for o in offers:
            weight=Q(totalK-o['K'],2*totalK)if totalK else Q(1,3)
            o['weight']=str(weight)
            weighted+=weight*o['rubles'][-1]
        meter=rounded(weighted)
        product=area*meter
        total=thousands(product)
        shares=[]
        for n,d in ([(3,22),(19,22)] if code=='H2' else [(23,80),(57,80)] if code=='H7' else [(1,1)]):
            value=Q(total*n,d)
            shares.append(dict(num=n,den=d,exact=str(value),rounded=thousands(value)))
            if code=='H7':shares[-1]['nominal']=rounded(value)
        rows.append(dict(code=code+label,why=why,area=float(area),offers=offers,weighted=str(weighted),
                         meter=meter,product=str(product),total=total,shares=shares))
        print(code+label,offers[0]['rubles'],str(weighted),meter,str(product),total,[s['rounded']for s in shares])
data=json.dumps(rows,ensure_ascii=False,indent=2)+'\n'
if '--write' in sys.argv:
    with out.open('x')as file:file.write(data)
else:assert out.read_text()==data,'The pre-registered rational examples changed'
