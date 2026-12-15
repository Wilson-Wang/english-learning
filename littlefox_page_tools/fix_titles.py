from fox_paths import STAGING, WORK
from pathlib import Path
import subprocess
from auto_cut import words
root=(Path.home() / 'VSCodeProjects' / 'LittleFox' / 'MagicMarker')
stage=STAGING/'MagicMarker'
for n,p,start,end in [(8,3,10.50,14.9),(21,3,10.8,19.97),(25,2,10.50,12.33)]:
 folder=next(stage.glob(f'{n:03}_*'))
 if end is None:
  import re
  rows=(WORK / 'fox-magic.log').read_text().splitlines()
  row=next(x for x in rows if x.startswith(f'MagicMarker {n:03} {p:03} '))
  end=float(row.split()[-1])
 source=next((root/'mp3').glob(f'{n:03}_*'))
 target=folder/f'page-{p:03}.mp3'
 tmp=target.with_suffix('.tmp.mp3')
 subprocess.run(['ffmpeg','-v','error','-y','-ss',str(start),'-i',str(source),'-t',str(round(end-start,3)),'-map','0:a:0','-c:a','libmp3lame','-q:a','3',str(tmp)],check=True)
 tmp.replace(target)
 if n==21:
  target.with_suffix('.txt').write_text('What do you have?\nI have plates. What do you have, Alex?\nI have napkins.\n',encoding='utf-8')
