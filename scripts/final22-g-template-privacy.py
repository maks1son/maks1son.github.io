"""Local-only inventory of sensitive classes. Summaries never contain original values."""
import zipfile,pathlib,re,json,xml.etree.ElementTree as X,sys
p=pathlib.Path(sys.argv[1]);z=zipfile.ZipFile(p);fields={}
for k in ['docProps/core.xml','word/document.xml']+[i for i in z.namelist() if re.fullmatch(r'word/(?:header|footer)\d+\.xml',i)]:
 r=X.fromstring(z.read(k));t=' '.join(''.join(x.itertext()) for x in r.iter() if x.tag.endswith('}t'))
 fields[k]=dict(populated_author_fields=sum(bool(x.text and x.text.strip()) and x.tag.split('}')[-1] in ['creator','lastModifiedBy'] for x in r.iter()),email_literal=bool(re.search(r'[\w.+-]+@[\w.-]+\.[a-z]{2,}',t,re.I)),workstation_paths=sum(bool(re.search(r'(?:[A-Z]:\\|/Users/|file://)',str(v),re.I))for x in r.iter()for v in x.attrib.values()))
print(json.dumps(dict(parts=fields,media=len([i for i in z.namelist() if i.startswith('word/media/')]),embedded=sum(i.startswith('word/embeddings/')for i in z.namelist()),comments=sum('comment' in i.lower()for i in z.namelist())),indent=2))
