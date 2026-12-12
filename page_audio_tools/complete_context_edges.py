#!/usr/bin/env python3
"""Complete edges located confidently in the source-context review."""
import os,re,subprocess
from pathlib import Path
DATA=Path(__file__).resolve().parent.parent/'JourneyToTheWest'
import sys
log=Path(sys.argv[1]) if len(sys.argv)>1 else Path('/private/tmp/journey-context-batch.log')
lower=float(sys.argv[2]) if len(sys.argv)>2 else .95
upper=float(sys.argv[3]) if len(sys.argv)>3 else 1.01
for line in log.read_text().splitlines():
    if 'UNCHANGED: no clear improvement' not in line:continue
    match=re.match(r'(\d+) (page-\d+).*baseline ([\d.]+) ([\d.]+).*?; (start|end) source phrase (.*?) score ([\d.]+) boundary ([\d.]+); candidate ([\d.]+) ([\d.]+)',line)
    if not match or not lower<=float(match[7])<upper:continue
    n=int(match[1]);stem=match[2];start=float(match[9]);end=float(match[10])
    folder=next((DATA/'page_audio').glob(f'{n:03}_*'));source=next((DATA/'mp3').glob(f'lv05-{n:03}_*.mp3'))
    out=folder/f'{stem}.mp3';tmp=Path('/private/tmp')/f'journey-edge-{os.getpid()}.mp3'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(start),'-i',str(source),'-t',str(end-start),'-map','0:a:0','-af','asetnsamples=n=1152:p=1','-c:a','libmp3lame','-q:a','3',str(tmp)],check=True)
    out.write_bytes(tmp.read_bytes());tmp.unlink()
    print(f'{n:03} {stem}: {start:.2f}-{end:.2f} source_score={match[7]}',flush=True)
