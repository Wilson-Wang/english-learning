from fox_paths import STAGING, WORK
import re,pickle
from pathlib import Path
log=(WORK / 'fox-magic.log')
ranges={}
for row in log.read_text().splitlines():
 m=re.match(r'MagicMarker (\d+) (\d+) [\d.]+ [01]{2} ([\d.]+) ([\d.]+)$',row)
 if m:ranges[(int(m[1]),int(m[2]))]=(float(m[3]),float(m[4]))
from pathlib import Path
from difflib import SequenceMatcher
from auto_cut import words
root=STAGING/'MagicMarker'
for folder in sorted(root.iterdir()):
 if not folder.name[:3].isdigit():continue
 cache=root/'cache'/f'{folder.name[:3]}.pickle'
 if not cache.exists():continue
 transcript=pickle.loads(cache.read_bytes())
 for f in sorted(folder.glob('page-*.txt')):
  # Sentence order is altered only when each sentence matches source speech
  # uniquely inside this page's allocated original-audio interval.
  text=f.read_text().strip()
  key=(int(folder.name[:3]),int(f.stem[-3:]))
  if key not in ranges:continue
  lo,hi=ranges[key]
  parts=[s.strip() for s in re.split(r'(?<=[.!?])\s*',text) if s.strip()]
  if len(parts)<2 or any(len(words(x))<2 for x in parts):continue
  match=[]
  for part in parts:
   target=words(part); matches=[]
   for i in range(len(transcript)-len(target)+1):
    observed=[w['text'] for w in transcript[i:i+len(target)]]
    if observed==target and lo-0.15<=transcript[i]['start'] and transcript[i+len(target)-1]['end']<=hi+0.15:matches.append(transcript[i]['start'])
   if len(matches)!=1:break
   match.append(matches[0])
  else:
   if match!=sorted(match):
    print(folder.name[:3],f.stem,match,' | ', ' / '.join(parts),flush=True)
    f.write_text('\n'.join(part for _,part in sorted(zip(match,parts)))+'\n',encoding='utf-8')
