"""Run from the project root with python3 -m Tools.oxford.finalize_v2 1 2 ..."""
import argparse
import io
import json
import re
import subprocess
from pathlib import Path
from zipfile import ZipFile

import fitz
from PIL import Image, ImageDraw, ImageFont, ImageOps
from ..audio.speech_windows import features, windows
from .build_v2 import ROOT, PROCESSED, sentences
from .reviewed_pages import PAGES

COLORS = ['#176856','#186593','#a13738','#594498','#0d6c80','#924820','#2c5285','#87456c','#39632d']
# Pages whose existing MP3 is shorter than the narration. Positions checked by listening.
RECUT = {
    ('3-28','7'): (25.16,6.42,[("“I can’t,” said Midge.",0,2.80),("“My mum wants these eggs.”",2.80,6.22)]),
    ('6-13','3'): (54.82,8.94,[("The children were doing a project on France.",0,4.01),
                               ("Mrs May showed them some pictures of Paris.",4.28,8.3)])
}

def cover(page, stage, label, series=False):
    color = COLORS[stage-1]
    size = (600,800)
    rect = page.rect
    if rect.width > rect.height and stage == 1:
        rect = fitz.Rect(rect.width*.238,rect.height*.027,rect.width*.786,rect.height*.98)
    pix = page.get_pixmap(matrix=fitz.Matrix(1150/rect.height,1150/rect.height),clip=rect)
    image = Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
    book = Image.new('RGB',size,color)
    w,h = (570,557) if series else (580,719)
    art = ImageOps.contain(image,(w,h),method=Image.Resampling.LANCZOS)
    top = 74 if series else 10
    draw=ImageDraw.Draw(book)
    draw.rounded_rectangle((10,top,589,top+h),12,fill='#fff9eb')
    book.paste(art,((600-art.width)//2,top+(h-art.height)//2))
    font='/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf'
    if series:
        draw.text((300,38),'Oxford Reading Tree',anchor='mm',font=ImageFont.truetype(font,43),fill='white')
    draw.text((300,710 if series else 763),label,anchor='mm',font=ImageFont.truetype(font,99 if series else 32),fill='#fff4cd')
    data=io.BytesIO()
    book.save(data,'JPEG',quality=93)
    return data.getvalue()

def cleaned(text):
    text = re.sub(r'[ẠạỊịồ]+i?(?=[a-zA-Z])', ' ', text)
    text = re.sub(r'[ẠạỊịồ]+i?', '', text).replace('›','')
    text = re.sub(r'(?<!Part )\b1\b','a',text)
    text = re.sub(r'\b1ve\b','gave',text)
    text = re.sub('(?<=[a-z])1(?=[a-z])','a',text)
    return text.replace("don't went", "don't want").strip()

def build(stage, args):
    source = ROOT / f'Stage {stage}'
    dest = args.output / f'Oxford-Tree-Stage-{stage}-v2.zip'
    work = args.work / f'stage-{stage}'
    manifest = dict(formatVersion=2,seriesId=f'oxford-tree-stage-{stage}',title=f'牛津树 Stage {stage}',
                    cover='covers/series.jpg',episodes=[])
    review=[]
    pdfs=sorted(source.glob('*.pdf'))
    if {p.stem for p in pdfs} != {p.name for p in (source/'page_audio').iterdir() if p.is_dir()}:
        raise ValueError(f'PDF and page audio mismatch: {source}')
    with ZipFile(dest.with_suffix('.part'),'w',allowZip64=False) as z:
        for pdf in pdfs:
            eid=pdf.stem[:4]
            prefix=f'episodes/{eid}'
            title=re.sub(r'[（(]无字书[）)]','',pdf.stem[4:]).replace('_',' ').strip()
            ep=dict(id=eid,title=title,cover=f'covers/{eid}.jpg',pdf=f'{prefix}/book.pdf',pageAudio={},pageSentences={})
            with fitz.open(pdf) as doc:
                dirs={str(p.number+1):'portrait' if p.rect.height>p.rect.width else 'landscape' for p in doc}
                ep.update(pageOrientation=dirs,orientation=dirs['1'] if len(set(dirs.values()))==1 else 'mixed')
                z.writestr(ep['cover'],cover(doc[0],stage,f'Stage {stage}   /   {eid[2:]}'))
                if pdf==pdfs[0]:
                    z.writestr(manifest['cover'],cover(doc[0],stage,f'Stage {stage}',True))
            z.write(pdf,ep['pdf'])
            timing=json.loads((work/(eid[2:]+'.json')).read_text())
            cache=args.features / f'ox-{eid}.json'
            signals=json.loads(cache.read_text()) if cache.exists() else {}
            for mp3 in sorted((source/'page_audio'/pdf.stem).glob('page-*.mp3')):
                page=str(int(mp3.stem[-3:]))
                path=f'{prefix}/pageAudio/{mp3.name}'
                if (eid,page) in RECUT:
                    start,length,lines=RECUT[eid,page]
                    audio=next(p for p in source.glob(eid+'*') if p.suffix.lower()=='.mp3')
                    target=work/f'{eid}-{page}.mp3'
                    subprocess.run(['ffmpeg','-v','error','-y','-ss',str(start),'-i',str(audio),'-t',str(length),
                                    '-map','0:a:0','-af','asetnsamples=n=1152:p=1','-q:a','2',str(target)],check=True)
                    z.write(target,path)
                    rows=[dict(text=t,start=a,end=b) for t,a,b in lines]
                else:
                    item=timing[page]
                    anchors=item['rows']
                    if (eid,page) in PAGES:
                        mp3 = work/f'{eid}-{page}.mp3'
                        signal = features(mp3.read_bytes())
                    else:
                        parts=sentences(mp3.with_suffix('.txt').read_text())
                        if len(parts)==len(anchors):
                            for row,part in zip(anchors,parts):
                                row['text']=cleaned(part)
                        signal=signals[page] if signals else features(mp3.read_bytes())
                    rows,issues=windows(anchors,signal,oxford=True)
                    if item['coverage']<.5 or issues:
                        review.append(f"- {eid} 第 {page} 页，识别相似度 {item['coverage']:.2f}，需复听的句间切点 {[i+1 for i in issues]}")
                    z.write(mp3,path)
                ep['pageAudio'][page]=path
                ep['pageSentences'][page]=rows
            manifest['episodes'].append(ep)
        z.writestr('manifest.json',json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
    dest.with_suffix('.part').replace(dest)
    (work/'review.md').write_text(f'# Stage {stage} 自动复核\n\n低相似度或无明显停顿的页面共 {len(review)} 页。\n\n'+'\n'.join(review))
    print(dest.name,len(pdfs),len(review),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('stages',type=int,nargs='+')
    parser.add_argument('--output',type=Path,default=ROOT/'import_packages')
    parser.add_argument('--work',type=Path,default=PROCESSED/'v2')
    parser.add_argument('--features',type=Path,default=PROCESSED/'v2/features')
    args=parser.parse_args()
    args.output.mkdir(parents=True,exist_ok=True)
    for stage in args.stages:
        build(stage,args)
