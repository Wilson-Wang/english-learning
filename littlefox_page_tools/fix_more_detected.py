from fox_paths import STAGING
from pathlib import Path
import subprocess,re
from auto_cut import read_pages
root=(Path.home() / 'VSCodeProjects' / 'LittleFox' / 'MagicMarker'); stage=STAGING/'MagicMarker'
fixes={39:{9:(55.91,59.08),10:(59.08,62.5)},42:{9:(55.33,61.7),10:(61.7,62.6),11:(62.6,68.78)},53:{18:(118.52,120.5)},54:{17:(111.82,114.2)},55:{7:(53.56,63.6),8:(63.6,70.2),9:(70.2,82.45)},56:{12:(90.81,99.8),13:(99.8,108.8),14:(108.8,111.0),15:(111.0,124.0)},69:{11:(81.36,89.6),12:(89.6,96.1),13:(96.1,104.47)}}
for n,ps in fixes.items():
 pdf=next((root/'pdf').glob(f'{n:03}_*'));src=next((root/'mp3').glob(f'{n:03}_*'));pages=read_pages(pdf);folder=stage/pdf.stem
 for p,(a,b) in ps.items():
  file=folder/f'page-{p:03}.mp3';temp=file.with_suffix('.tmp.mp3')
  subprocess.run(['ffmpeg','-v','error','-y','-ss',str(a),'-i',str(src),'-t',str(round(b-a,3)),'-c:a','libmp3lame','-q:a','3',str(temp)],check=True)
  temp.replace(file)
  text=folder/f'page-{p:03}.txt'
  if not text.exists():text.write_text(re.sub(r'\bY\s+ou\b','You',pages[p-1]['text'])+'\n',encoding='utf-8')
  print(n,p,a,b,flush=True)
