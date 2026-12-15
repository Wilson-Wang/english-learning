import pickle, re
from difflib import SequenceMatcher
from functools import lru_cache
from align import HERE, words, audio_words

MANUAL={
 13:['Who is it?','Biff','and Chip.','Mum','and Kipper.','Floppy','and a spaceman.',"No, it’s Dad."],
 14:['Oh, Floppy!','No, Floppy!',None,'Oh, Floppy!',None,'No, Floppy!',None,'Floppy Floppy.'],
 15:['Mum and Dad.','Mum, Kipper','and Dad.','Mum, Kipper,','Dad and Chip.','Biff, Mum, Kipper,','Dad, Chip,','and Floppy.'],
 16:['A rug,','a sheet,',None,'a big box,',None,'a little box,',None,'Kipper.'],
 17:['Dad and Mum.','Mum and Dad.','Kipper, Chip and Biff.','Kipper, Biff and Dad.','Mum, Chip and Floppy.','Chip, Biff and Kipper.','Dad and Floppy.','Oh, Floppy!'],
 18:['The frying pan,','the flour,','the eggs,','the milk,','the butter,','the pancake,',None,'the pancake race.'],
}
OVERRIDES={21:{3:'Chip did this.',4:'It is Biff.',5:'Biff did this.',6:'It is Kipper.',
               7:'Kipper did this.',8:'It is Mum.',9:'Oh, no!',10:'Floppy did this.'},
           22:{3:'Get Biff.'},23:{3:'Go!'},26:{9:'Oh, no!'},38:{11:'They ran after Dad.'},
           43:{10:'Splat!'},45:{10:'But not if I can see a cat.'},47:{10:'Oh no! Oh no!'},
           48:{7:'Pat it flat.',10:'... not a hat.'}}

@lru_cache(maxsize=100000)
def norm(s):
    return ' '.join('mum' if w=='mom' else w for w in words(s))

@lru_cache(maxsize=200000)
def similarity(a,b):
    return SequenceMatcher(None,norm(a),norm(b),autojunk=False).ratio()

def candidates(caption, heard):
    ts=words(caption); count=len(ts); result=[]
    for a in range(len(heard)):
        if heard[a]['start']<28: continue
        for size in range(max(1,count-2),count+4):
            b=a+size
            if b>len(heard):break
            phrase=' '.join(w['text'] for w in heard[a:b])
            score=similarity(caption,phrase)-.035*abs(size-count)
            if score>=.57:result.append((score,a,b))
    return sorted(result,reverse=True)

def references(number, heard):
    region=pickle.loads((HERE/'cache'/'regions'/'1'/f'{number:02}.pickle').read_bytes())
    full=pickle.loads((HERE/'cache'/'ocr_fixed'/'1'/f'{number:02}.pickle').read_bytes())
    if number in MANUAL:return [(i+3,t) for i,t in enumerate(MANUAL[number])]
    if number in OVERRIDES and number==21:return list(OVERRIDES[number].items())
    indexes=sorted(map(int,region))
    if number==40:indexes=[2]+[p for p in indexes if 2<p<14]
    if number==41:indexes=[p for p in indexes if p<14]
    refs=[]
    for page in indexes:
        if page in OVERRIDES.get(number,{}):
            refs.append((page,OVERRIDES[number][page]));continue
        extra=region.get(str(page),[])
        lines=extra+[l for l in full[page-1] if not any(abs(l['y']-v['y'])<.02 for v in extra)]
        lines=sorted((l for l in lines if re.search('[A-Za-z]',l['text']) and .025<l['y']<.96),key=lambda l:-l['y'])
        groups=[]
        for i,line in enumerate(lines):
            group=[line['text']]
            for j in range(i,min(i+5,len(lines))):
                if j>i:
                    if lines[j-1]['y']-lines[j]['y']>.095:break
                    group.append(lines[j]['text'])
                text=' '.join(group)
                if len(words(text))<2 or len(words(text))>45:continue
                best=candidates(text,heard)
                if best:
                    score=best[0][0]
                    if score>=.67:groups.append((score*min(1,len(words(text))/3)+.015*min(len(words(text)),12),text))
        refs.append((page,max(groups)[1] if groups else None))
    return refs

def align(number, data=None):
    if data is None:data=pickle.loads((HERE/'cache'/'stage1'/f'{number:02}.pickle').read_bytes())
    heard=audio_words(data)
    raw=[w['text'] for s in data for w in s['words'] if words(w['text'])]
    if len(raw)!=len(heard):raise ValueError((number,'token count'))
    refs=references(number,heard)
    states=[(0,0,[])]
    for page,text in refs:
        if text is None:
            states=[(score,end,path+[(page,None,None)]) for score,end,path in states];continue
        opts=candidates(text,heard)
        new={}
        for total,end,path in states:
            for score,a,b in opts:
                if a<end:continue
                value=total+score*max(2,len(words(text)))-.025*max(0,a-end-3) if end else total+score*max(2,len(words(text)))
                if b not in new or value>new[b][0]:new[b]=(value,b,path+[(page,text,(a,b,score))])
            value=total-1.8*max(2,len(words(text)))
            if end not in new or value>new[end][0]:new[end]=(value,end,path+[(page,text,None)])
        states=sorted(new.values(),reverse=True,key=lambda x:x[0])[:80]
    path=max(states,key=lambda x:x[0])[2];out=[]
    for page,text,span in path:
        if not span:
            if text is None:out.append({'page':page,'skip':'插画页'})
            else:out.append({'page':page,'issue':'无法对应旁白','pdf':text})
            continue
        a,b,score=span
        spoken=' '.join(raw[a:b]).strip()
        spoken=spoken[0].upper()+spoken[1:]
        if spoken[-1] not in '.!?':spoken+='.'
        if norm(spoken)==norm(text):spoken=text
        else:spoken+='\n［PDF：'+text+'；旁白转写待试听确认］'
        out.append({'page':page,'text':spoken,'start':max(0,float(heard[a]['start'])-.08),
                    'end':float(heard[b-1]['end'])+.08,'score':score,'pdf':text})
    return out
