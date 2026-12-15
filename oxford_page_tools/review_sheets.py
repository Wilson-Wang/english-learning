from oxford_paths import WORK
import pickle, re
from pathlib import Path
import pypdfium2 as pdf
from PIL import Image, ImageDraw

here=WORK
root=(Path.home() / 'VSCodeProjects' / '牛津树' / 'Stage 1')
files={int(re.match(r'\d+-(\d+)',p.name)[1]):p for p in root.glob('*.pdf')}
items=[]
for n in range(13,61):
    for p in pickle.loads((here/'cache'/'stage1_aligned'/f'{n:02}.pickle').read_bytes()):
        if 'issue' in p:items.append((n,p['page']))
dest=here/'review_sheets';dest.mkdir(exist_ok=True)
for off in range(0,len(items),20):
    sheet=Image.new('RGB',(1200,880),'white');draw=ImageDraw.Draw(sheet)
    for k,(n,page) in enumerate(items[off:off+20]):
        doc=pdf.PdfDocument(files[n]);im=doc[page-1].render(scale=1).to_pil().convert('RGB');im.thumbnail((225,190))
        x=(k%5)*240;y=(k//5)*220
        sheet.paste(im,(x+(240-im.width)//2,y));draw.text((x+8,y+195),f'{n:02} p{page}',fill='black')
    sheet.save(dest/f'{off//20+1:02}.jpg',quality=90)
print(len(items),'pages')
