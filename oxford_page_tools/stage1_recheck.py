import pickle, re
from pathlib import Path
import torch, whisper
from align import ROOT,HERE

torch.set_num_threads(4)
model=whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'),device='cpu')
dest=HERE/'cache'/'stage1_small';dest.mkdir(parents=True,exist_ok=True)
audios={int(re.match(r'\d+-(\d+)',p.name)[1]):p for p in (ROOT/'Stage 1').glob('*.mp3')}
for n in range(1,61):
    out=dest/f'{n:02}.pickle'
    if out.exists():continue
    pages=pickle.loads((HERE/'cache'/'stage1_aligned'/f'{n:02}.pickle').read_bytes())
    if n>12 and not any('issue' in p or '待试听' in p.get('text','') for p in pages):continue
    audio=whisper.load_audio(str(audios[n]));sr=whisper.audio.SAMPLE_RATE;offset=28
    r=model.transcribe(audio[offset*sr:],language='en',fp16=False,word_timestamps=True,
                       temperature=0,condition_on_previous_text=False,verbose=None)
    data=[]
    for s in r['segments']:
        data.append({'start':float(s['start']+offset),'end':float(s['end']+offset),'text':s['text'].strip(),
            'words':[{'text':w['word'].strip(),'start':float(w['start']+offset),'end':float(w['end']+offset)} for w in s['words']]})
    out.write_bytes(pickle.dumps(data));print(n,flush=True)
print('STAGE 1 SECOND PASS DONE',flush=True)
