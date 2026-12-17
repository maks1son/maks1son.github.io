"""Independent model for FINAL-22; no JS, application imports, source tables, private records or spreadsheets."""
from decimal import Decimal as D, getcontext, ROUND_HALF_UP
from fractions import Fraction as F
from pathlib import Path
import json
getcontext().prec=60
def d(v): return D(str(v))
def rnd(v,unit='1'): return (v/d(unit)).quantize(d(1),rounding=ROUND_HALF_UP)*d(unit)
def dec(f): return d(f.numerator)/d(f.denominator)
def amount(u,area): return int(rnd(rnd(u)*d(area),'1000'))
def rows(base,*steps,shared=False):
    b=d(base); pos=b; result=[]
    for label,kind,x,y in steps:
        x=d(x); y=d(y); basis=b if shared else pos
        if kind=='pct':delta=basis*x/100
        elif kind=='ratio':delta=basis*(x/y-1)
        elif kind=='obj':delta=x/y
        elif kind=='sqm':delta=x
        else:raise ValueError(kind)
        before=pos;pos+=delta
        result.append(dict(label=label,before=str(before),basis=str(basis),delta=str(delta),after=str(pos),roubles=int(rnd(pos))))
    return dict(base=base,steps=result,unit=str(pos),total50=amount(pos,50))
def weigh(ids,prices,raw):
    ws=[F(raw[i],sum(raw)) for i in range(len(raw))]
    unit=sum(d(v)*dec(w) for v,w in zip(prices,ws))
    n=len(prices); mean=rnd(sum(map(d,prices))/n)
    sd=rnd((sum((d(x)-mean)**2 for x in prices)/(n-1)).sqrt()) if n>1 else None
    return dict(ids=ids,weights=[str(w) for w in ws],unit=str(unit),total50=amount(unit,50),sampleSD=None if sd is None else str(sd),V=None if sd is None else str(sd/mean*100))
def counts(c):
    n=len(c);s=sum(c);return [s-v for v in c] if n>1 and s else [1]*n
P=lambda n: ('скидка' if n<0 else 'надбавка','pct',n,1)
out={'base':100000,'cases':{
 'discount':rows(100000,P(-5.8)),
 'floor':rows(100000,('коэффициент пары','ratio','.93',1)),
 'inverseFloor':rows(100000,('поменяли квартиры','ratio',1,'.93')),
 'sequential':rows(100000,P(-6),P(2)), 'shared':rows(100000,P(-6),P(2),shared=True),
 'mixed':rows(100000,P(-5.8),('пара этажей','ratio','.93',1)),
 'orderA':rows(100000,('на весь аналог','obj',100000,50),P(-10)),
 'orderB':rows(100000,P(-10),('на весь аналог','obj',100000,50)),
 'money':rows(100000,('сумма на м²','sqm',-1000,1)),
 'indices':rows(100000,('сопоставимые индексы','ratio',108,100)),
 },'samples':{
 'manual':weigh(['a','b','c'],[90000,100000,110000],[2,3,5]),
 'manualWithoutA':weigh(['b','c'],[100000,110000],[3,5]),
 'count':weigh(['a','b','c'],[90000,100000,110000],counts([1,2,3])),
 'countWithoutA':weigh(['b','c'],[100000,110000],counts([2,3])),
 'only':weigh(['c'],[110000],[1]),'equal':weigh(['a','b','c'],[100000]*3,[1]*3),
 },'shares':{'total':4772000,'quarter':int(d(4772000)/4),'threeQuarters':int(d(4772000)*3/4)},'reject':['нулевой знаменатель','отсутствует цена включённого аналога','все исключены','неизвестная единица','повторный обратный множитель','поздние наблюдения безвыходно','неизвестность не равна нулю']}
if __name__=='__main__':print(json.dumps(out,ensure_ascii=False,indent=2))
