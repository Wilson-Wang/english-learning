from west_paths import SOURCE, WORK
import json, sys
from pathlib import Path
from difflib import SequenceMatcher
from align import ROOT, sentences, tokens
from faster_whisper.audio import decode_audio
HERE=WORK
stats={'filled':0,'skipped':0}
for folder in sorted(p for p in ROOT.iterdir() if p.is_dir()):
    path=HERE/'timelines'/(folder.name[:3]+'.json')
    data=json.loads(path.read_text())
    for page,rows in data['pages'].items():
        src=folder/('page-%03d.txt'%int(page))
        ss=sentences(src.read_text())
        existing=[r['text'] for r in rows]
        blocks=SequenceMatcher(None,ss,existing,autojunk=False).get_matching_blocks()
        result=[]; a=b=0
        for i,j,n in blocks:
            missing=ss[a:i]
            if missing:
                audio=decode_audio(str(src.with_suffix('.mp3')),sampling_rate=16000)
                left=result[-1]['end'] if result else 0
                right=rows[j]['start'] if j<len(rows) else len(audio)/16000
                candidates=[s for s in missing if len(tokens(s))>=2 or s.endswith(('!','?','.”','!”','?”'))]
                weights=[max(1,len(tokens(s))) for s in candidates]
                if candidates and right-left >= sum(weights)*.09:
                    # Trim silence using 20 ms energy windows within the unmatched interval.
                    import numpy as np
                    lo=int(left*16000); hi=int(right*16000)
                    chunk=audio[lo:hi]
                    frames=[k for k in range(0,len(chunk)-320,320) if np.mean(chunk[k:k+320]**2)>0.00015]
                    if frames:
                        left=max(left,(lo+frames[0])/16000)
                        right=min(right,(lo+frames[-1]+320)/16000)
                    if right>left:
                        span=right-left; t=left
                        for s,w in zip(candidates,weights):
                            end=t+span*w/sum(weights)
                            result.append({'text':s,'start':round(t,3),'end':round(end,3)})
                            t=end; stats['filled']+=1
                    else: stats['skipped']+=len(candidates)
                else: stats['skipped']+=len(candidates)
            result.extend(rows[j:j+n])
            a=i+n; b=j+n
        data['pages'][page]=result
    (HERE/'repaired').mkdir(exist_ok=True)
    (HERE/'repaired'/path.name).write_text(json.dumps(data,ensure_ascii=False))
print(stats)
