from oxford_paths import WORK
from pathlib import Path
import pypdfium2 as pdf
from PIL import Image,ImageDraw
r=(Path.home() / 'VSCodeProjects' / '牛津树' / 'Stage 1')
out=WORK/'sheets';out.mkdir(exist_ok=True)
for p in sorted(r.glob('*.pdf')):
 n=int(p.name.split('-')[1].split()[0]); d=pdf.PdfDocument(p)
 cols=5; w,h=240,175; rows=(len(d)+cols-1)//cols
 im=Image.new('RGB',(cols*w,rows*h+32),'white');dr=ImageDraw.Draw(im);dr.text((8,8),p.name,fill='black')
 for i in range(len(d)):
  thumb=d[i].render(scale=.5).to_pil().convert('RGB');thumb.thumbnail((w-10,h-20))
  x=(i%cols)*w+(w-thumb.width)//2;y=32+(i//cols)*h
  im.paste(thumb,(x,y));dr.text(((i%cols)*w+8,y+h-19),str(i+1),fill='black')
 im.save(out/f'{n:02}.jpg',quality=85)
