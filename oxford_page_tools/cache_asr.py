from oxford_paths import WORK
import pickle,re
from pathlib import Path
from faster_whisper import WhisperModel
root=(Path.home() / 'VSCodeProjects' / '牛津树')
base=WORK/'cache'/'asr'
model=WhisperModel(str(Path.home()/'.cache/whisper/faster-whisper-base'),device='cpu',compute_type='int8',cpu_threads=4)
for stage in range(2,10):
 dest=base/str(stage);dest.mkdir(parents=True,exist_ok=True)
 folder=root/f'Stage {stage}'
 audios={}
 for p in sorted(folder.iterdir()):
  if p.suffix.lower()=='.mp3':
   n=int(re.match(r'\d+-(\d+)',p.name)[1])
   if n not in audios or p.name.split()[0].endswith(f'-{n:02}'):audios[n]=p
 for pdf in sorted(p for p in folder.iterdir() if p.suffix.lower()=='.pdf'):
  n=int(re.match(r'\d+-(\d+)',pdf.name)[1]);out=dest/f'{n:02}.pickle'
  if out.exists():continue
  segments,_=model.transcribe(str(audios[n]),language='en',word_timestamps=True)
  data=[{'start':s.start,'end':s.end,'text':s.text.strip(),'words':[{'start':w.start,'end':w.end,'text':w.word.strip()} for w in s.words]} for s in segments]
  out.write_bytes(pickle.dumps(data));print(f'{stage} {n:02} {len(data)} segments',flush=True)
 print(f'STAGE {stage} DONE',flush=True)
