"""Generate an evidence index, not a pass/fail report, for the current entry.
Usage: python3 scripts/stability-a-inventory.py OUTPUT_DIR [EVENTS_DIR ...]
The hand-verified map (FUNCTION-MATRIX.md) is authoritative for state changes.
"""
from pathlib import Path
from collections import defaultdict, Counter
import csv,json,re,sys
root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
entry=(root/'index.html').read_text()
assert 'src="/src/night/main.js"' in entry
queue=[root/'src/night/main.js'];sources={};edges=[]
links=re.compile(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["'](\.{1,2}/[^"'?]+\.(?:m?js))["']""")
while queue:
 p=queue.pop()
 if p in sources:continue
 assert p.is_relative_to(root/'src')
 data=sources[p]=p.read_text()
 for hit in links.finditer(data):
  target=(p.parent/hit[1]).resolve()
  if not target.is_file():continue
  edges.append((str(p.relative_to(root)),str(target.relative_to(root))))
  queue.append(target)
assert root/'src/night/workspace-ui.js' in sources and root/'src/app.js' not in sources
controls=defaultdict(set);labels=defaultdict(set);events=defaultdict(set)
safe=r'[A-Za-z][A-Za-z0-9_-]{0,62}'
attr=re.compile(r"""\b(data-(?:(?:[a-z]+-)?action|nav|(?:case-)?tab|order-form|role-switch|(?:[a-z]+-)?filter|transfer-mode|report-subview|(?:toggle|set|select)-setting|diag-target|period|chart-view|prod-scope|ctrl-period|or-section))=["']([\wА-Яа-яЁё -]{1,60})["']""")
control_id=re.compile(r"""(?<![\w-])id=["']("""+safe+r""")[\"']""")
handler=re.compile(r"""getElementById\(["']("""+safe+r""")[\"']\)\??\.(?:addEventListener|on\w+)""")
element=re.compile(r"""<(button|select|input|textarea|summary|form|a)\b[^>]{0,680}>""",re.S)
factories={
 'notes.js':{'r-action':['hn','Dr','no']},
 'visit-workspace.js':{'vs-action':['_']},
 'versions.js':{'v-action':['Ha']},
 'backup.js':{'wb-action':['Ya']},
 'offline.js':{'of-action':['t1']},
 'queue.js':{'ls-action':['Ie','Zs'],'w-action':['eo']},
 'inspection-ui.js':{'i-action':['w','C','je']},
 'description-ui.js':{'ds-action':['S','Z','R']},
 'scenario-workspace.js':{'sc-action':['y','j','N']},
}
def clean(text):
 text=re.sub(r'\$\{[^{}]*\}|<[^>]+>',' ',text)
 text=' '.join(text.split())
 return text[:100].strip() if re.search('[А-Яа-яЁё]',text) and not re.search(r'[{};=]',text) else ''
for p,data in sources.items():
 def remember(key,hit,label=''):
  name=str(p.relative_to(root));line=1+data.count('\n',0,hit.start())
  controls[key].add(f'{name}:{line}')
  value=clean(label)
  if value:labels[key].add(value)
 for hit in element.finditer(data):
  tag=hit.group()
  title=re.search(r"""(?:aria-label|title|placeholder)=["']([^"'<>]{2,130})["']""",tag)
  label=title[1] if title else ''
  if not label and hit[1] in ['button','summary']:
   rest=data[hit.end():hit.end()+220]
   if '</'+hit[1]+'>' in rest:label=rest.split('</'+hit[1]+'>',1)[0]
  match=control_id.search(tag)
  if match:remember('#'+match[1],hit,label)
  for m in attr.finditer(tag):remember(m[1]+'='+m[2],hit,label)
 for hit in handler.finditer(data):remember('#'+hit[1],hit)
 for hit in attr.finditer(data):
  if hit[1] in ['data-nav','data-tab','data-report-subview','data-or-section','data-filter','data-action']:remember(hit[1]+'='+hit[2],hit)
 helpers=dict(factories.get(p.name,{}))
 if p.name.startswith('orders-'):helpers.update({'order-action':['button','chip'],'order-form':['form']})
 if p.name.startswith('import-'):helpers.update({'imp-action':['button']})
 if p.name.startswith('listing-'):helpers.update({'ls-action':['Ie','Zs']})
 for target,functions in helpers.items():
  rx=r"""\b(?:%s)\(\s*["'](%s)["']\s*,\s*(?:["']([^"'\n]{1,120})["'])?"""%('|'.join(functions),safe)
  for hit in re.finditer(rx,data):remember('data-'+target+'='+hit[1],hit,hit[2] or '')
for folder in sys.argv[2:]:
 for p in Path(folder).glob('*.mjs.json'):
  for event in json.loads(p.read_text()):
   events[event['selector']].add((event['source'],event['route'],event['kind']))
def table(name,header,rows):
 with (out/name).open('w',encoding='utf-8-sig',newline='') as f:
  writer=csv.writer(f,delimiter=';');writer.writerow(header);writer.writerows(rows)
table('CLIENT-GRAPH.csv',['Модуль','Статический или динамический импорт'],[('index.html','src/night/main.js'),*sorted(set(edges))])
def owner(key):
 sites=' '.join(controls[key])
 if key.startswith(('data-r-action','data-i-action','data-wb-action','data-vs-action','data-vr-action','data-rte-','data-ctrl-','data-chart-','data-period','data-filter=','data-dash-')):return 'A'
 if 'egrn' in key or 'egrn' in sites:return 'C'
 if key.startswith(('#btn-equal-shares','#btn-export-word-rte','#case-trade-','#btn-transfer-','#staff-add','#settings-emp-')):return 'A'
 if key.startswith('data-of-action'):return 'F'
 if re.search(r'order-|orders-|data-w-action|ctrl-period|draft|role-switch|case-object|toggle-pin|delete-case|card-open',key+' '+sites):return 'B'
 if re.search(r'-(imp|ds)-|import-|description-',key+' '+sites):return 'C'
 if re.search(r'-(ls|sc)-|map|listing-|scenario-|analog',key+' '+sites):return 'D'
 if re.search(r'-(q|v)-|quality-|versions|share|word|excel|print|export|adjust|report|calc',key+' '+sites):return 'E'
 if key.startswith(('data-nav','summary','data-role')):return 'F'
 return 'A'
rows=[]
for key in sorted(controls.keys()|events.keys()):
 ev=sorted(events.get(key,()))
 refs=sorted(controls.get(key,()))
 name=' · '.join(sorted(labels.get(key,()))[:3])
 state='Есть событие' if ev else 'Не наблюдалось в протоколируемом прогоне'
 rows.append([owner(key),key,name,state,' | '.join(sorted(set(x[0] for x in ev))),' | '.join(sorted(set(x[1] for x in ev))),' | '.join(sorted(set(x[2] for x in ev))),' | '.join(refs) if refs else 'Создаётся динамически / поле формы'])
table('CONTROL-INDEX.csv',['Раздел матрицы','Команда / поле','Подпись, если статическая','Наблюдение (не приёмка)','Исполненный сценарий','Маршруты','Событие','Обработчик или шаблон'],rows)
table('CONTROL-EVENTS.csv',['Команда / поле','Сценарий','Маршрут','Событие'],[(k,*row) for k in sorted(events) for row in sorted(events[k])])
print(json.dumps({'entry':'index.html','modules':len(sources),'static':sum(bool(v) for v in controls.values()),'dynamicOrStaticWithEvent':len(events),'total':len(rows),'groups':dict(Counter(r[0] for r in rows))},ensure_ascii=False))
