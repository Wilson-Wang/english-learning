from west_paths import SOURCE, WORK
import json, re, subprocess, shutil
from pathlib import Path
from zipfile import ZipFile, ZIP_STORED
from PIL import Image, ImageOps
HERE=WORK

COV=HERE/'covers'
COV.mkdir(exist_ok=True)
def directions(path):
    info=subprocess.check_output(['pdfinfo','-box',str(path)],text=True)
    n=int(re.search(r'Pages:\s+(\d+)',info)[1])
    info=subprocess.check_output(['pdfinfo','-f','1','-l',str(n),'-box',str(path)],text=True)
    sizes={int(i):(float(w),float(h)) for i,w,h in re.findall(r'Page\s+(\d+) size:\s+([\d.]+) x ([\d.]+) pts',info)}
    rotations={int(i):int(r) for i,r in re.findall(r'Page\s+(\d+) rot:\s+(\d+)',info)}
    if len(sizes)!=n or len(rotations)!=n: raise ValueError(str(path))
    result={}
    for i,(w,h) in sizes.items():
        if rotations[i]%180: w,h=h,w
        result[str(i)]='portrait' if h>w else 'landscape'
    return result
def assets():
    (HERE/'tmp').mkdir(parents=True, exist_ok=True)
    for pdf in sorted((SOURCE/'pdf').glob('*.pdf')):
        num=pdf.name[:3]
        target=COV/(num+'.jpg')
        if num=='001' or target.exists(): continue
        prefix=HERE/'tmp'/'render'
        subprocess.run(['pdftoppm','-f','1','-l','1','-scale-to','1000','-png',str(pdf),str(prefix)],check=True,stdout=subprocess.DEVNULL)
        imgpath=next((HERE/'tmp').glob('render-*.png'))
        with Image.open(imgpath) as im:
            w,h=im.size
            im=im.crop((int(w*.12),int(h*.09),int(w*.88),int(h*.92))).convert('RGB')
            im=ImageOps.contain(im,(600,800))
            canvas=Image.new('RGB',(600,800),'white')
            canvas.paste(im,((600-im.width)//2,(800-im.height)//2))
            canvas.save(target,quality=90)
        imgpath.unlink()
    for name in ['series.png','001.png']:
        with Image.open(COV/name) as im:
            ImageOps.fit(im,(600,800),method=Image.Resampling.LANCZOS).save(HERE/'tmp'/name)
if __name__=='__main__':
    import sys
    if len(sys.argv)>1 and sys.argv[1]=='assets':
        assets()
        quit()
    source=SOURCE/'Journey-to-the-West-108-Episodes.zip'
    dest=SOURCE.parent/'import_packages'/'Journey-to-the-West-v2.zip'
    pdfs={p.name[:3]:p for p in (SOURCE/'pdf').glob('*.pdf')}
    with ZipFile(source) as z, ZipFile(dest,'x',compression=ZIP_STORED,allowZip64=False) as out:
        m=json.loads(z.read('manifest.json'))
        m['formatVersion']=2
        m['cover']='covers/series.png'
        out.write(HERE/'tmp'/'series.png',m['cover'])
        for e in m['episodes']:
            num=e['id']
            timeline=json.loads((HERE/'repaired'/(num+'.json')).read_text())
            e['pageSentences']=timeline['pages']
            e['pageOrientation']=directions(pdfs[num])
            dirs=set(e['pageOrientation'].values())
            e['orientation']='mixed' if len(dirs)>1 else next(iter(dirs))
            e['cover']='covers/'+num+('.png' if num=='001' else '.jpg')
            out.write(HERE/'tmp'/'001.png' if num=='001' else COV/(num+'.jpg'),e['cover'])
        for entry in z.infolist():
            if entry.filename=='manifest.json': continue
            with z.open(entry) as a, out.open(entry.filename,'w') as b: shutil.copyfileobj(a,b)
        out.writestr('manifest.json',json.dumps(m,ensure_ascii=False,separators=(',',':')))
