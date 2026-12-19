from pathlib import Path as P
import json,sys
root=P('../../../Junior科普&故事')
books={}
for f in sorted(root.glob('*/*/pdf/*.pdf')):
 a=f.parent.parent;k=('F' if '故事' in a.parent.name else 'N')+a.name[-1]+('%02d'%int(f.stem.split()[0]))
 mp=a/'mp3'/(f.stem+'.mp3')
 if not mp.exists():print('missing',f,list((a/'mp3').glob(f.stem.split()[0]+' *')))
 books[k]=[str(f),str(mp)]
if __name__=='__main__':
 from faster_whisper import WhisperModel
 model=WhisperModel(str(next((P.home()/'.cache/huggingface/hub/models--Systran--faster-whisper-base/snapshots').iterdir())),device='cpu',compute_type='int8',cpu_threads=2)
 for k,(pdf,mp) in sorted(books.items(),reverse=True):
  if k[1]<"4" or k[0]!='F' or P(k+'.story').exists():continue
  words=[[w.word.strip(),float(w.start),float(w.end)] for seg in model.transcribe(mp,language='en',word_timestamps=True,beam_size=1,condition_on_previous_text=False)[0] for w in seg.words]
  P(k+'.story').write_text(json.dumps(words))
