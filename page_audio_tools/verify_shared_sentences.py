#!/usr/bin/env python3
"""Check common cross-page speech is covered by both audio intervals."""
import pickle,re
from difflib import SequenceMatcher
from pathlib import Path
from auto_cut import words,read_pages

DATA=Path(__file__).resolve().parent.parent/'JourneyToTheWest'
intervals={}
for f in (Path('/private/tmp/journey-final-waveform2.log'),Path('/private/tmp/journey-changed-waveform.log'),Path('/private/tmp/journey-final-changed-waveform.log')):
 for line in f.read_text().splitlines():
  m=re.match(r'(\d+) page-(\d+) \w+ strength=[\d.]+ start=([\d.]+)/[\d.]+ end=([\d.]+)/',line)
  if m:intervals[(int(m[1]),int(m[2]))]=(float(m[3]),float(m[4]))
for n in range(1,109):
 folder=next((DATA/'page_audio').glob(f'{n:03}_*'));paths=sorted(folder.glob('page-*.txt'));pdf=next((DATA/'pdf').glob(f'{n:03}_*.pdf'));raw=read_pages(pdf)
 transcript=pickle.loads((Path('/private/tmp/journey-word-cache')/f'{n:03}.pickle').read_bytes())
 for left,right in zip(paths,paths[1:]):
  p=int(left.stem[-3:]);q=int(right.stem[-3:]);raw_end=raw[p-1]['text'].rstrip().rstrip('\"”’\'').rstrip()
  if raw_end.endswith(('.', '!', '?')):continue
  a=words(left.read_text());b=words(right.read_text());size=0
  for k in range(min(len(a),len(b)),1,-1):
   if a[-k:]==b[:k]:size=k;break
  if not size:continue
  start1,end1=intervals[n,p];start2,end2=intervals[n,q];lo=max(start1,start2);hi=min(end1,end2)
  if hi<=lo:
   print(f'{n:03} {p:03}-{q:03} REVIEW no shared audio for {size} words',flush=True);continue
  heard=[w for w in transcript if float(w['end'])>=lo-.15 and float(w['start'])<=hi+.15]
  blocks=SequenceMatcher(None,a[-size:],[w['text'] for w in heard],autojunk=False).get_matching_blocks();matched=[(i+x,j+x) for i,j,k in blocks for x in range(k)]
  if not matched or matched[0][0]!=0 or matched[-1][0]!=size-1 or len(matched)/size<.8:
   print(f'{n:03} {p:03}-{q:03} UNKNOWN overlap={hi-lo:.2f} words={size}',flush=True);continue
  first=float(heard[matched[0][1]]['start']);last=float(heard[matched[-1][1]]['end'])
  status='PASS' if lo<=first+.15 and hi>=last-.15 else 'REVIEW'
  print(f'{n:03} {p:03}-{q:03} {status} overlap={lo:.2f}-{hi:.2f} speech={first:.2f}-{last:.2f} words={size}',flush=True)
