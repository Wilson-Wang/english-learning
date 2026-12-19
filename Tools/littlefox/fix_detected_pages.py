from fox_paths import STAGING
from pathlib import Path
import subprocess
from auto_cut import read_pages
root=(Path.home() / 'VSCodeProjects' / 'LittleFox' / 'MagicMarker')
stage=STAGING/'MagicMarker'
fixes={4:{7:(27.64,31.9),8:(31.9,34.6),9:(34.6,42.4)},13:{7:(34.2,41.05),8:(41.05,42.15),9:(42.15,45.87)},21:{9:(50.4,53.05),10:(53.05,56.65)},25:{8:(44.72,51.6),9:(51.6,58.0),11:(58.0,64.20),12:(64.20,69.25),13:(69.25,75.75),14:(75.75,80.6),15:(80.6,87.0)},27:{10:(55.84,58.5),11:(58.5,61.2)},36:{10:(52.13,58.92),11:(58.92,62.13)}}
for n,ps in fixes.items():
 pdf=next((root/'pdf').glob(f'{n:03}_*'));src=next((root/'mp3').glob(f'{n:03}_*'));pages=read_pages(pdf);folder=stage/pdf.stem
 for p,(a,b) in ps.items():
  file=folder/f'page-{p:03}.mp3';temp=file.with_suffix('.tmp.mp3')
  subprocess.run(['ffmpeg','-v','error','-y','-ss',str(a),'-i',str(src),'-t',str(round(b-a,3)),'-c:a','libmp3lame','-q:a','3',str(temp)],check=True)
  temp.replace(file)
  text=folder/f'page-{p:03}.txt'
  if not text.exists():text.write_text(pages[p-1]['text']+'\n',encoding='utf-8')
  print(n,p,a,b,flush=True)
