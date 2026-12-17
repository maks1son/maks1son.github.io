"""Read official Natural Earth simple shapefiles (XY polygon/polyline); see docs/final22-map-data.md."""
from pathlib import Path
import zipfile,struct,json,sys,hashlib
def read(path):
    with zipfile.ZipFile(path) as z: b=z.read(next(n for n in z.namelist() if n.endswith('.shp')))
    assert len(b)>=100 and struct.unpack_from('>i',b)[0]==9994
    out=[]; p=100
    while p<len(b):
        length=struct.unpack_from('>i',b,p+4)[0]*2; p+=8;s=b[p:p+length];p+=length
        typ=struct.unpack_from('<i',s)[0]
        if not typ:continue
        assert typ in (3,5)
        n,m=struct.unpack_from('<ii',s,36); starts=list(struct.unpack_from('<'+'i'*n,s,44))+[m]; offsets=44+4*n
        for i in range(n):
            pts=[struct.unpack_from('<dd',s,offsets+j*16) for j in range(starts[i],starts[i+1])]
            # Round to 0.1 degree. These paths never determine address, distance or price.
            coords=[]
            for x,y in pts:
                point=[round(x*10),round(y*10)]
                if not coords or point!=coords[-1]:coords.append(point)
            if len(coords)<(4 if typ==5 else 2):continue
            if typ==5 and coords[0]!=coords[-1]:coords.append(coords[0])
            out.append([v for pt in coords for v in pt])
    return out
if __name__=='__main__':
    data=[read(p) for p in sys.argv[1:3]]
    Path(sys.argv[3]).write_text('// Natural Earth 1:110m physical data, public domain. See docs/final22-map-data.md.\nexport const [land,rivers]='+json.dumps(data,separators=(',',':'))+';\n')
