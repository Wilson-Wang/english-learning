import io
import numpy as np
from faster_whisper.audio import decode_audio
from faster_whisper.vad import get_vad_model
def features(data):
    a=decode_audio(io.BytesIO(data))
    probs=get_vad_model()(np.pad(a,(0,-len(a)%512))).flatten()
    rms=np.sqrt((np.pad(a,(0,-len(a)%160)).reshape(-1,160)**2).mean(axis=1))
    return [len(a),np.rint(100*probs).astype(int).tolist(),np.rint(-20*np.log10(rms+1e-6)).astype(int).tolist()]
def windows(rows, data, *, oxford=False):
    samples, prob, attenuation = data
    duration = samples / 16000
    t = np.arange(len(attenuation)) / 100
    vad = np.interp(t, np.arange(len(prob))*.032+.016, prob)/100
    db = np.array(attenuation)
    voice_level = np.percentile(db, 15)
    energy = np.clip((voice_level + 21 - db)/16, 0, 1)
    def smooth(x, n):
        return np.convolve(x, np.ones(n)/n, 'same')
    voice = smooth(vad, 7)
    active = smooth(energy, 5)
    cost = .55*voice + .45*active
    # Prefer the middle of a speech pause when both old timestamps land in a word.
    starts = [r['start'] for r in rows]
    ends = [r['end'] for r in rows]
    nearby = smooth(cost, 19)
    cuts = [0]
    uncertain = []
    for i, (left, right) in enumerate(zip(ends,starts[1:])):
        bias = .055 if oxford else .15
        goal = (left+right)/2+bias
        lo = max((starts[i]+left)/2, left-.28, cuts[-1]+.06)
        hi = min((right+ends[i+1])/2, right+(.32 if oxford else .68))
        a,b = max(0,round(lo*100)),min(round(hi*100)+1,len(t))
        if a>=b:
            raise ValueError((i,lo,hi,rows))
        distances = np.maximum(0,np.maximum(left-t[a:b],t[a:b]-right))
        # A long quiet interval is stronger evidence than a single low sample.
        objective = cost[a:b] + .52*nearby[a:b] + .49*distances + .19*abs(t[a:b]-goal)
        cut = int(objective.argmin())+a
        cuts.append(cut/100)
        if cost[cut]>.43: uncertain.append(i)
    cuts.append(duration)
    result=[]
    for i, (r, start,end) in enumerate(zip(rows,starts,ends)):
        lo,hi = cuts[i:i+2]
        first=max(lo,start-.14)
        last=min(hi,end+.20)
        # Voice detection can lag a vowel onset and include a short echo.
        a,b = round(max(lo,start-.70)*100),round(min(hi,end+1.08)*100)
        hits = np.flatnonzero((voice[a:b]>.48)&(active[a:b]>.16))+a
        if len(hits):
            first=max(lo,min(first,hits[0]/100-.115))
            last=min(hi,max(last,hits[-1]/100+.17))
            if first<start-.26 and hits[0]/100 < start-.35:
                gaps=np.flatnonzero(np.diff(hits)>23)
                for g in gaps:
                    if hits[g]/100 < start-.15 and hits[g+1]/100 < end:
                        first=max(lo,min(start-.12,hits[g+1]/100-.115))
            if last>end+.38:
                for g in np.flatnonzero(np.diff(hits)>25):
                    if hits[g]/100>=end-.12 and hits[g+1]/100>end+.25:
                        last=min(hi,max(end+.15,hits[g]/100+.17))
                        break
        if start - lo < .48:
            first=lo
        if hi - end < .94:
            last=hi
        first=max(lo,min(first,hi-.01))
        last=min(hi,max(last,first+.01))
        result.append(dict(text=r['text'],start=round(float(first),3),end=min(int(duration*1000)/1000,round(float(last),3))))
    return result, uncertain
