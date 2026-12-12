#!/usr/bin/env python3
import os,pickle,re,subprocess
from difflib import SequenceMatcher
from pathlib import Path
import torch,whisper
from auto_cut import words

DATA=Path(__file__).resolve().parent.parent/'JourneyToTheWest'
intervals={}
for f in (Path('/private/tmp/journey-final-waveform2.log'),Path('/private/tmp/journey-changed-waveform.log'),Path('/private/tmp/journey-final-changed-waveform.log')):
 for line in f.read_text().splitlines():
  m=re.match(r'(\d+) page-(\d+) \w+ strength=[\d.]+ start=([\d.]+)/[\d.]+ end=([\d.]+)/',line)
  if m:intervals[(int(m[1]),int(m[2]))]=(float(m[3]),float(m[4]))
torch.set_num_threads(4);model=whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'),device='cpu');wav=Path('/private/tmp')/f'journey-shared-{os.getpid()}.wav'
for line in Path('/private/tmp/journey-shared-final.log').read_text().splitlines():
 m=re.match(r'(\d+) (\d+)-(\d+) UNKNOWN ',line)
 if not m:continue
 ep,p,q=map(int,m.groups());folder=next((DATA/'page_audio').glob(f'{ep:03}_*'));a=words((folder/f'page-{p:03}.txt').read_text());b=words((folder/f'page-{q:03}.txt').read_text())
 size=next(k for k in range(min(len(a),len(b)),1,-1) if a[-k:]==b[:k]);target=a[-size:];lo=max(intervals[ep,p][0],intervals[ep,q][0]);hi=min(intervals[ep,p][1],intervals[ep,q][1]);source=next((DATA/'mp3').glob(f'lv05-{ep:03}_*.mp3'))
 subprocess.run(['ffmpeg','-v','error','-y','-ss',str(lo),'-i',str(source),'-t',str(hi-lo),'-ac','1','-ar','16000',str(wav)],check=True)
 text=model.transcribe(str(wav),language='en',fp16=False,verbose=None)['text'];heard=words(text);blocks=SequenceMatcher(None,target,heard,autojunk=False).get_matching_blocks();aligned=[i+x for i,_,n in blocks for x in range(n)]
 coverage=len(aligned)/len(target);first=bool(aligned and aligned[0]==0);last=bool(aligned and aligned[-1]==len(target)-1);status='PASS' if coverage>=.9 and first and last else 'REVIEW'
 print(f'{ep:03} {p:03}-{q:03} {status} {coverage:.3f} {int(first)}{int(last)} target={" ".join(target)} | {text.strip()}',flush=True)
wav.unlink(missing_ok=True)
