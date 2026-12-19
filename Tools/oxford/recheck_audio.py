import pickle, re, sys
from pathlib import Path
import numpy as np
import torch, whisper
from align import ROOT, HERE, prepare, match_pages
from boundaries import refine
from cut import check_edges

torch.set_num_threads(4)
model=whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'),device='cpu')
for stage in map(int,sys.argv[1:]):
    folder=ROOT/f'Stage {stage}'; audios={}
    for p in sorted(folder.iterdir()):
        if p.suffix.lower()=='.mp3':
            n=int(re.match(r'\d+-(\d+)',p.name)[1])
            if n not in audios or p.name.split()[0].endswith(f'-{n:02}'):audios[n]=p
    dest=HERE/'cache'/'asr_small'/str(stage);dest.mkdir(parents=True,exist_ok=True)
    for pdf in sorted(folder.glob('*.pdf')):
        n=int(re.match(r'\d+-(\d+)',pdf.name)[1]);out=dest/f'{n:02}.pickle'
        if out.exists():continue
        pages,transcript=prepare(stage,n)
        matches=refine(pages,match_pages(pages,transcript,.2),transcript)
        active=[i for i,m in enumerate(matches) if 'start' in m]
        intervals=[]
        for i,(p,m) in enumerate(zip(pages,matches)):
            if not p['tokens'] or ('start' in m and check_edges(p,m,transcript) and m.get('coverage',0)>=.65):continue
            if 'start' in m:a,b=m['start']-1.5,m['end']+1.5
            else:
                left=next((matches[j]['end'] for j in reversed(active) if j<i),None)
                right=next((matches[j]['start'] for j in active if j>i),None)
                if left is None or right is None or right-left>30:continue
                a,b=left-1,right+1
            intervals.append((max(0,a),b))
        merged=[]
        for a,b in sorted(intervals):
            if merged and a<=merged[-1][1]+1:merged[-1]=(merged[-1][0],max(b,merged[-1][1]))
            else:merged.append((a,b))
        patches=[]
        if merged:
            audio=whisper.load_audio(str(audios[n]));sr=whisper.audio.SAMPLE_RATE
            for a,b in merged:
                b=min(b,len(audio)/sr)
                result=model.transcribe(audio[int(a*sr):int(b*sr)],language='en',fp16=False,
                    word_timestamps=True,temperature=0,condition_on_previous_text=False,verbose=None)
                words=[{'text':w['word'].strip(),'start':float(w['start']+a),'end':float(w['end']+a)}
                       for s in result['segments'] for w in s['words']]
                patches.append((a,b,words))
        out.write_bytes(pickle.dumps(patches))
        print(stage,n,len(patches),flush=True)
    print('STAGE',stage,'SMALL DONE',flush=True)
