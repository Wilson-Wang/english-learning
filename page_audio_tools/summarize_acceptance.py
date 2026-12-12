#!/usr/bin/env python3
"""Summarize automated checks without presenting uncertain speech as verified."""
import re
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
TEMP=Path('/private/tmp')
status={};base={}
for kind in ('independent','remaining','chunks'):
 for part in 'ab':
  for line in (TEMP/f'journey-{kind}-{part}.log').read_text().splitlines():
   m=re.match(r'(\d{3}) (page-\d{3}) (PASS|REVIEW) ([\d.]+) ([01]{2}) \| (.*)',line)
   if not m:continue
   key=(int(m[1]),int(m[2][-3:]));status[key]=status.get(key,False) or m[3]=='PASS'
   if kind!='chunks':base[key]=(float(m[4]),m[5],m[6])
for path in [TEMP/'journey-repair-a.log',TEMP/'journey-repair-b.log',TEMP/'journey-repair-remaining.log']:
 for line in path.read_text().splitlines():
  m=re.match(r'(\d{3}) page-(\d{3}) UPDATED [\d.]+->([\d.]+) edges=11',line)
  if m and float(m[3])>=.9:status[int(m[1]),int(m[2])]=True
for line in (TEMP/'journey-completed-recheck.log').read_text().splitlines():
 m=re.match(r'(\d{3}) page-(\d{3}) PASS ',line)
 if m:status[int(m[1]),int(m[2])]=True

# Source-context recognition supports a missing edge only if its matched phrase
# is covered by the final audio interval and its confidence is high.
intervals={}
for path in [TEMP/'journey-final-waveform2.log',TEMP/'journey-final-changed-waveform.log']:
 for line in path.read_text().splitlines():
  m=re.match(r'(\d+) page-(\d+) PASS strength=[\d.]+ start=([\d.]+)/[\d.]+ end=([\d.]+)/',line)
  if m:intervals[int(m[1]),int(m[2])]=(float(m[3]),float(m[4]))
for path in [TEMP/'journey-context-batch.log',TEMP/'journey-context-remaining.log']:
 for line in path.read_text().splitlines():
  m=re.match(r'(\d+) page-(\d+).*',line)
  if not m:continue
  key=(int(m[1]),int(m[2]))
  if key not in base or key not in intervals:continue
  coverage,edges,_=base[key]
  if coverage<.9:continue
  supported=[edges[0]=='1',edges[1]=='1']
  for edge,phrase,score,bound in re.findall(r'(start|end) source phrase (.*?) score ([\d.]+) boundary ([\d.]+)',line):
   if float(score)<.95:continue
   actual=intervals[key];bound=float(bound)
   if edge=='start' and actual[0]<=bound+.08:supported[0]=True
   if edge=='end' and actual[1]>=bound-.08:supported[1]=True
  if all(supported):status[key]=True
# Independent, focused rechecks for numerical transcription, long gaps and
# severe clipped starts. Each was examined against the corresponding source.
confirmed={(2,6),(13,3),(15,14),(34,8),(34,11),(36,8),(41,2),(42,10),(43,12),(54,2),(79,6),(88,7),(95,5),(103,7),(108,8)}
for key in confirmed:status[key]=True
# These wording/effect questions remain open despite surrounding-word matches.
for key in {(44,8),(38,4),(93,6),(93,10),(96,11)}:status[key]=False
pending=sorted(k for k,v in status.items() if not v)
episodes=sorted({n for n,p in pending})
shared=[]
for line in (TEMP/'journey-shared-final-independent.log').read_text().splitlines():
 m=re.match(r'(\d{3}) (\d{3})-(\d{3}) REVIEW [\d.]+ [01]{2} target=(.*?) \| (.*)',line)
 if m:shared.append((int(m[1]),int(m[2]),int(m[3]),m[4],m[5]))
lines=['西游记逐页音频：验收待确认清单','',
 '已检查 108 集的文件配对、音频可读取性及与原音频的波形对应；跨页句子另做了重叠区间核查。',
 '以下页面的语音识别、拟声词或源文用词仍有疑点。模型可能漏词或误识别人名；本清单不等同于已确认有错。',
 f'按逐页严格口径：通过 {sum(status.values())} 页，待确认 {len(pending)} 页；涉及 {len(episodes)} 集。',
 '第 44 集第 8 页需重点核听：PDF 为 “I must go.”，两个语音模型均识别为 “Let us go.”，可能是源音频与 PDF 的用词差异。','',
 '逐页待确认：']
for n,p in pending:
 d=next((ROOT/'JourneyToTheWest/page_audio').glob(f'{n:03}_*'))
 lines.append(f'第 {n} 集 page-{p:03}  {d.name}/page-{p:03}.mp3')
lines+=['',f'跨页共同句子识别仍有差异（{len(shared)} 处；波形重叠存在，需核听具体词语）：']
for n,p,q,target,heard in shared:lines.append(f'第 {n} 集 page-{p:03}/page-{q:03}：文本 {target}；识别 {heard}')
(ROOT/'page_audio_tools/自动核对提示.txt').write_text('\n'.join(lines)+'\n',encoding='utf-8')
print(f'pages={len(status)} passed={sum(status.values())} pending={len(pending)} passed_episodes={108-len(episodes)} pending_episodes={len(episodes)} shared_pending={len(shared)}')
print('episodes:',','.join(map(str,episodes)))
