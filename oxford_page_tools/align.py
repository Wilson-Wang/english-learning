from oxford_paths import WORK
import re,pickle,subprocess,sys
from pathlib import Path
from difflib import get_close_matches
from difflib import SequenceMatcher
from collections import Counter,defaultdict
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'page_audio_tools'))
from auto_cut import words,match_pages

ROOT=(Path.home() / 'VSCodeProjects' / '牛津树')
HERE=WORK
TOKEN=re.compile(r"[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)?")

def audio_words(data):
    result=[]
    for segment in data:
        for w in segment['words']:
            for token in words(w['text']):result.append({'text':token,'start':w['start'],'end':w['end']})
    return result

def prepare(stage,number,better=False):
    ocr_dir='ocr_fixed'
    ocr=pickle.loads((HERE/'cache'/ocr_dir/str(stage)/f'{number:02}.pickle').read_bytes())
    asr=HERE/'cache'/('stage1' if stage==1 else f'asr/{stage}')/f'{number:02}.pickle'
    transcript=audio_words(pickle.loads(asr.read_bytes()))
    vocab=set(w['text'] for w in transcript)
    region_file=HERE/'cache'/'regions'/str(stage)/f'{number:02}.pickle'
    if region_file.exists():
        for page, extra in pickle.loads(region_file.read_bytes()).items():
            index=int(page)-1
            original=ocr[index]
            if better:
                selected=[]; used=set()
                def quality(line):
                    ts=words(line['text'])
                    return sum(1 for t in ts if t in vocab)/max(1,len(ts)) + .01*min(len(ts),10)
                for new in extra:
                    nearby=[(i,line) for i,line in enumerate(original) if abs(line['y']-new['y'])<.025]
                    if nearby:
                        i,line=max(nearby,key=lambda pair:quality(pair[1]));used.update(j for j,_ in nearby)
                        selected.append(line if quality(line)>=quality(new) else new)
                    else:selected.append(new)
                selected.extend(line for i,line in enumerate(original) if i not in used)
            else:selected=extra+[line for line in original if not any(abs(line['y']-new['y'])<.025 for new in extra)]
            ocr[index]=sorted(selected,key=lambda line:-line['y'])
    joined={a['text']+b['text']:a['text']+' '+b['text'] for a,b in zip(transcript,transcript[1:])}
    trigrams={f"{a['text']} {b['text']} {c['text']}" for a,b,c in zip(transcript,transcript[1:],transcript[2:])}
    corrections={}
    def correct(m):
        t=m.group();low=t.lower().replace('’',"'")
        if low in vocab or len(low)<3:return t
        if low not in corrections:
            opts=get_close_matches(low,vocab|joined.keys(),n=1,cutoff=.80)
            corrections[low]=(joined.get(opts[0],opts[0]) if opts else low)
        fixed=corrections[low]
        return fixed.capitalize() if t[0].isupper() else fixed
    pages=[]
    short=stage==6 and len(ocr)<15
    for i,lines in enumerate(ocr,1):
        selected=[]
        for line in lines:
            t=line['text'].strip()
            if not TOKEN.search(t) or not any(c.isalpha() for c in t):continue
            if not short and stage!=1 and not (.06<line['y']<.48 or line['y']>.78):continue
            selected.append((line,t))
        raw=' '.join(t for _,t in selected)
        skip=(not short and (i==1 or (stage!=1 and (i==2 or i>len(ocr)-2))))
        skip=skip or (not short and any(s in raw.lower() for s in ('before reading','after reading','play a game','read with biff','reading together','how did i do','isbn','oxford university press')))
        if stage==1 or short:
            selected=[]
            heard=[w['text'] for w in transcript]
            positions=defaultdict(list)
            for k,w in enumerate(heard):
                if transcript[k]['start']>=28:positions[w].append(k)
            for line,t in [(a,b) for a,b in [(x,x['text'].strip()) for x in lines] if TOKEN.search(b)]:
                if short and any(s in t.lower() for s in ('before reading','after reading','how did i do','reading together','isbn','oxford university press')):continue
                ts=words(TOKEN.sub(lambda m:correct(m),t))
                if len(ts)<2:continue
                best=(0,0)
                anchors=sorted(((j,tok) for j,tok in enumerate(ts) if tok in positions),key=lambda a:len(positions[a[1]]))[:2]
                anchors=[(j,k) for j,tok in anchors for k in positions[tok]]
                starts={max(0,k-j+d) for j,k in anchors for d in (-1,0,1)}
                for start in starts:
                    for length in range(max(1,len(ts)-2),len(ts)+3):
                        score=SequenceMatcher(None,ts,heard[start:start+length],autojunk=False).ratio()
                        if score>best[0]:best=(score,start)
                if best[0]>=.68:selected.append((line,t,best[1]))
            if short:selected.sort(key=lambda x:x[2])
            else:selected.sort(key=lambda x:(-x[0]['y'],x[0]['x']))
            raw=' '.join(t for _,t,_ in selected)
        if stage>1 and not short:
            raw='\n'.join(t for _,t in selected)
        text=TOKEN.sub(correct,raw).strip()
        text=re.sub(r'\b(\w+)\s+o\s+(\w+)\b',lambda m: m[1]+' a '+m[2] if f'{m[1].lower()} a {m[2].lower()}' in trigrams else m[0],text)
        if skip:text=''
        pages.append({'page':i,'text':text,'tokens':words(text),'cover':False,'duplicate_of':None})
    if stage>1 and not short:
        # OCR also sees labels in illustrations. Keep the lines that align to the narration.
        ref=[];line_ranges=[]
        for page in pages:
            ranges=[]
            for line in page['text'].split('\n'):
                tokens=words(line)
                if tokens:
                    ranges.append((len(ref),len(ref)+len(tokens),line));ref.extend(tokens)
            line_ranges.append(ranges)
        heard=[w['text'] for w in transcript]
        matching=SequenceMatcher(None,ref,heard,autojunk=False).get_matching_blocks()
        hits={a+j for a,b,n in matching for j in range(n)}
        for page,ranges in zip(pages,line_ranges):
            kept=[line for a,b,line in ranges if sum(k in hits for k in range(a,b))/(b-a)>= (.75 if b-a<=3 else .5)]
            page['text']=' '.join(kept);page['tokens']=words(page['text'])
    return pages,transcript

def report(stage,number):
    pages,transcript=prepare(stage,number)
    matches=match_pages(pages,transcript,.2)
    for p,m in zip(pages,matches):
        if p['tokens']:
            print(f'{p["page"]:02} {m["status"]:9} {m.get("coverage",0):.2f} {int(m.get("start_matched",False))}{int(m.get("end_matched",False))} {m.get("start",0):.1f}-{m.get("end",0):.1f} | {p["text"][:110]}')

if __name__=='__main__':report(int(sys.argv[1]),int(sys.argv[2]))
