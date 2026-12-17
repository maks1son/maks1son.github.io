from PIL import Image,ImageOps,ImageDraw
import pathlib,sys,math,json
root=pathlib.Path(sys.argv[1]);dst=root/'sheets';dst.mkdir(exist_ok=True)
for series in sorted(root.glob('pages-*')):
 pngs=sorted(series.glob('p*.jpg')); stats=[]
 for i in range(0,len(pngs),12):
  subset=pngs[i:i+12];sheet=Image.new('RGB',(960,math.ceil(len(subset)/4)*340),'#ccd1d5');dr=ImageDraw.Draw(sheet)
  for j,p in enumerate(subset):
   im=Image.open(p); im.thumbnail((224,305));x=(j%4)*240+8;y=(j//4)*340+22;sheet.paste(im,(x,y));dr.text((x,y-17),series.name+" / "+p.stem,fill='#10263d');g=ImageOps.grayscale(im);mask=g.point(lambda x:255 if x<160 else 0);outer=mask.getbbox();stats.append({'page':p.stem,'ink_ratio':round(mask.histogram()[255]/(im.width*im.height),4),'ink_bounds':outer})
  sheet.save(dst/(series.name+'-'+str(i//12+1)+'.jpg'),quality=90)
 (series/'ink.json').write_text(json.dumps(stats,indent=2))
