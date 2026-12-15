import pickle
from align import HERE, words

def overlay(stage, number, transcript, conservative=False):
    path=HERE/'cache'/'asr_small'/str(stage)/f'{number:02}.pickle'
    if not path.exists():return transcript
    patches=pickle.loads(path.read_bytes())
    for a,b,raw in patches:
        if conservative:
            if len(raw)>10 and len({w['text'].lower().strip('.,!?') for w in raw})/len(raw)<.25:continue
            groups=[]
            for w in raw:
                if not groups or w['start']-groups[-1][-1]['end']>1.5:groups.append([])
                groups[-1].append(w)
            intervals=[(g[0]['start']-.25,g[-1]['end']+.25) for g in groups]
        else:intervals=[(a,b)]
        transcript=[w for w in transcript if not any(l <= (w['start']+w['end'])/2 < r for l,r in intervals)]
        for w in raw:
            for token in words(w['text']):transcript.append({'text':token,'start':w['start'],'end':w['end']})
    transcript=sorted((dict(w) for w in transcript),key=lambda w:(w['start'],w['end']))
    for left,right in zip(transcript,transcript[1:]):
        if left['end']>right['start']:
            boundary=(left['end']+right['start'])/2
            left['end']=min(boundary,right['end']);right['start']=max(boundary,left['start'])
    return transcript
