#!/usr/bin/env python3
"""Open locally produced OOXML in Writer/Calc. No downloads or product imports.

Use an isolated, temporary LibreOffice profile. Strip the cached value of every
formula in *copies* before opening, then ask Calc to write the books back.
The E01 canary also changes trade (B8) to -10%; test that its result changes.
"""
from pathlib import Path
import json
import os
import hashlib
import time
import re
import subprocess
import shutil
import sys
import tempfile
import zipfile
from lxml import etree as ET

root=Path(sys.argv[1]).resolve()
source=root/'office'
cache=Path(sys.argv[sys.argv.index('--reuse')+1]).resolve() if '--reuse' in sys.argv else None
terms=['E01','E02','E03','E04','E05','E06','E07','E08','E07R']
halfway='--halfway' in sys.argv
if halfway:
    terms=['H'+str(i)+suffix for suffix in ('','-LOW','-HIGH')for i in range(1,8)]
    if '--centres-only' in sys.argv:terms=terms[:7]
    if '--nominal-only' in sys.argv:terms=[code for code in terms if code.startswith('H7')]
def originals(ext):
    paths=[source/(name+'.'+ext) for name in terms]
    for path in paths:
        if not path.is_file(): raise FileNotFoundError(path)
    return paths
def without_cache(book,dest,canary=False):
    count=0
    with zipfile.ZipFile(book) as src,zipfile.ZipFile(dest,'w',compression=zipfile.ZIP_DEFLATED) as out:
        for name in src.namelist():
            data=src.read(name)
            if re.fullmatch(r'xl/worksheets/sheet\d+\.xml', name):
                xml=ET.fromstring(data)
                for cell in xml.iter('{*}c'):
                    value=cell.find('{*}v')
                    if cell.find('{*}f') is not None and value is not None:
                        count+=1
                        cell.remove(value)
                    if canary and name=='xl/worksheets/sheet1.xml' and cell.get('r')=='B8':
                        if float(value.text)!=0: raise ValueError('The canary starts with 0% trade')
                        value.text='-0.1'
                data=ET.tostring(xml,encoding='UTF-8',xml_declaration=True,standalone=True)
            out.writestr(name,data)
    if count<30: raise ValueError('Formula cache missing from input')
    return count

with tempfile.TemporaryDirectory(prefix='lo-',dir=root) as temp:
    tmp=Path(temp)
    prefix=['soffice','-env:UserInstallation='+(tmp/'profile').as_uri(),'--headless']
    editor=subprocess.check_output([*prefix,'--version'],text=True).strip()
    log=root/'libreoffice.json'
    metadata=json.loads(log.read_text()) if log.exists() else {'editor':editor,'stripped':{},'files':{}}
    if metadata['editor']!=editor:raise ValueError('Run a different editor in a new evidence directory')
    prior={}
    if cache and (cache/'libreoffice.json').is_file():
        memo=json.loads((cache/'libreoffice.json').read_text())
        if memo['editor']==editor:prior=memo['files']
    def fingerprint(path):
        # A ZIP's modification time is irrelevant; all uncompressed member bytes
        # and names must match. This also covers cache stripping and the canary.
        h=hashlib.sha256()
        if path.suffix in ('.xlsx','.docx'):
            with zipfile.ZipFile(path) as book:
                for name in sorted(book.namelist()):
                    h.update(name.encode())
                    h.update(hashlib.sha256(book.read(name)).digest())
        else:h.update(path.read_bytes())
        return h.hexdigest()

    def convert(paths,kind,dirname):
        target=root/dirname
        target.mkdir(exist_ok=True)
        # One file per process: shared hosts can kill a bulk Calc export.
        # Resume only a completed conversion matching both input and output.
        env={**os.environ,'SAL_USE_VCLPLUGIN':'svp','MAX_CONCURRENCY':'2','SAL_DISABLE_OPENCL':'1','MALLOC_ARENA_MAX':'2'}
        for file in paths:
            outfile=target/(file.stem+'.'+kind)
            key=dirname+'/'+outfile.name
            source_hash=fingerprint(file)
            if outfile.exists():
                entry=metadata['files'].get(key)
                if entry and entry['input']==source_hash and entry['output']==fingerprint(outfile):
                    print('Previously verified conversion: '+key,flush=True)
                    continue
                raise FileExistsError('Mismatch: use a new evidence directory: '+str(outfile))
            # Optional local result recheck. Require equal editor, the full
            # uncompressed content of every ZIP member, and the output hash.
            # Otherwise a new real conversion is mandatory.
            previous=prior.get(key)
            if previous and previous.get('input')==source_hash and (cache/key).is_file() and previous.get('output')==fingerprint(cache/key):
                shutil.copyfile(cache/key,outfile)
                if fingerprint(outfile)!=previous['output']:raise ValueError('Bad result copy')
                metadata['files'][key]={**previous,'reused':True}
                log.write_text(json.dumps(metadata,indent=2)+'\n')
                print('Reverified identical input/output: '+key,flush=True)
                continue
            start=time.monotonic()
            with tempfile.TemporaryDirectory(prefix='conversion-',dir=tmp) as dst:
                subprocess.run([*prefix,'--convert-to',kind,'--outdir',dst,str(file)],env=env,check=True,timeout=420)
                generated=Path(dst)/outfile.name
                if generated.stat().st_size==0:raise ValueError('Empty output')
                generated.rename(outfile)
            duration=round(time.monotonic()-start,2)
            metadata['files'][key]={'input':source_hash,'output':fingerprint(outfile),'seconds':duration}
            log.write_text(json.dumps(metadata,indent=2)+'\n')
            print(key,duration,'s',flush=True)
    books=originals('xlsx')
    docs=[] if halfway else originals('docx')
    uncached=[]
    for file in (books if halfway else [*books,books[0]]):
        canary=len(uncached)==len(books)
        dest=tmp/('E01-CANARY.xlsx' if canary else file.name)
        metadata['stripped'][dest.stem]=without_cache(file,dest,canary)
        uncached.append(dest)
    (root/'libreoffice.json').write_text(json.dumps(metadata,indent=2)+'\n')
    if halfway:
        convert(uncached,'xlsx','recalculated')
        print('Calc: boundary books recalculated:',len(uncached))
    else:
        convert(docs,'pdf','writer')
        convert([uncached[-1],*uncached[:-1]],'xlsx','recalculated')
        convert(books,'pdf','calc')
        print('LibreOffice: 9 DOCX, 9 XLSX, 10 recalculations including independent canary.')
