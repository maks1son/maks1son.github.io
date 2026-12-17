# In: public GeoNames cities15000.zip + alternatenames/RU.zip. No addresses sent to a service.
from pathlib import Path
from zipfile import ZipFile
from collections import defaultdict
import sys,json,hashlib,re
folder=Path(sys.argv[1]);target=Path(sys.argv[2])
with ZipFile(folder/'cities15000.zip') as z: cities={r[0]:r for r in (v.split('\t') for v in z.read('cities15000.txt').decode().splitlines()) if r[8]=='RU' and r[6]=='P'}
names=defaultdict(list)
with ZipFile(folder/'RU.zip') as z:
 for line in z.open('RU.txt'):
  r=line.decode().rstrip('\r\n').split('\t');r+=['']*(10-len(r))
  if r[1] not in cities or r[2]!='ru' or any(r[i] for i in [6,7,9]) or not re.fullmatch(r'[А-ЯЁа-яё][А-ЯЁа-яё -]{1,60}',r[3]):continue
  names[r[1]].append((r[4]=='1',r[3]))
mapping=defaultdict(list)
for i,rs in names.items():
 preferred=sorted(set(n for p,n in rs if p)) or sorted(set(n for p,n in rs))
 if len(preferred)!=1:continue
 n=preferred[0];mapping[n.casefold().replace('ё','е')].append([n,round(float(cities[i][5]),3),round(float(cities[i][4]),3)])
data=[rs[0] for key,rs in sorted(mapping.items()) if len(rs)==1 and key not in ['тольятти','самара','поволжский']]
target.write_text('// GeoNames, CC BY 4.0. City centres only; see docs/final22-map-data.md.\nexport const cityCentres='+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
print(len(data),'unambiguous Russian labels; input SHA256:',*[hashlib.sha256((folder/f).read_bytes()).hexdigest() for f in ('cities15000.zip','RU.zip')])
