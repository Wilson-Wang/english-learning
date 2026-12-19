from west_paths import SOURCE, WORK
import json, re, sys, time
from pathlib import Path
from difflib import SequenceMatcher
import numpy as np
from faster_whisper import WhisperModel
from faster_whisper.audio import decode_audio
ROOT=SOURCE/'page_audio'
OUT=WORK/'timelines'
OUT.mkdir(exist_ok=True)
MODEL=next((Path.home() / '.cache' / 'huggingface' / 'hub' / 'models--Systran--faster-whisper-base' / 'snapshots').iterdir())
def tokens(s):
    return re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)?",s.lower().replace('’',"'"))
def sentences(s):
    s=' '.join(s.split())
    return [x.strip() for x in re.split(r'(?<=[.!?])\s+(?=[A-Z“"])|(?<=[.!?][”"])\s+(?=[A-Z“"])',s) if x.strip()]
def run(model, folder):
    output={}; stats=[]
    for mp3 in sorted(folder.glob('page-*.mp3')):
        page=str(int(mp3.stem.split('-')[1]))
        audio=decode_audio(str(mp3),sampling_rate=16000)
        dur=len(audio)/16000
        ss=sentences(mp3.with_suffix('.txt').read_text())
        segments,_=model.transcribe(audio,language='en',word_timestamps=True,beam_size=1,condition_on_previous_text=False)
        heard=[]
        for segment in segments:
            for w in segment.words:
                for t in tokens(w.word): heard.append((t,w.start,w.end))
        ref=tokens(' '.join(ss)); mapping={}
        for a,b,n in SequenceMatcher(None,ref,[w[0] for w in heard],autojunk=False).get_matching_blocks():
            for j in range(n): mapping[a+j]=heard[b+j]
        rows=[]; last=0; pos=0
        for sentence in ss:
            count=len(tokens(sentence))
            hits=[mapping[i] for i in range(pos,pos+count) if i in mapping]
            pos+=count
            if not hits:
                print('UNMATCHED',folder.name[:3],page,sentence,flush=True)
                continue
            start=max(last,0,round(hits[0][1],3)); end=min(round(dur,3),round(hits[-1][2],3))
            if end<=start:
                raw=max(0,round(hits[0][1],3))
                if rows and end>raw:
                    boundary=round((raw+end)/2,3)
                    rows[-1]['end']=boundary
                    start=boundary
                if end<=start:
                    print('UNMATCHED',folder.name[:3],page,sentence,flush=True)
                    continue
            rows.append(dict(text=sentence,start=start,end=end)); last=end
            stats.append(len(hits)/max(1,count))
        if not rows: raise ValueError(f'No sentences {folder.name} {page}')
        output[page]=rows
    return {'pages':output,'minCoverage':min(stats),'meanCoverage':sum(stats)/len(stats)}

if __name__=='__main__':
    model=WhisperModel(str(MODEL),device='cpu',compute_type='int8',cpu_threads=6)
    folders=sorted(p for p in ROOT.iterdir() if p.is_dir())
    if len(sys.argv)>1: folders=folders[:int(sys.argv[1])]
    for folder in folders:
        if not folder.is_dir(): continue
        dest=OUT/(folder.name[:3]+'.json')
        if dest.exists(): continue
        t=time.time()
        try:
            data=run(model,folder)
            dest.write_text(json.dumps(data,ensure_ascii=False))
            print(folder.name[:3],round(time.time()-t,1),data['minCoverage'],data['meanCoverage'],flush=True)
        except ValueError as e: print('ERROR',e,flush=True)
