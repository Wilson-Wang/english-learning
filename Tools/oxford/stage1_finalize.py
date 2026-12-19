import pickle, re
from collections import Counter
from difflib import SequenceMatcher
from align import ROOT,HERE,words
from cut import encode
from stage1_pictures import pages as pictures
from stage1_captions import align,norm

def spoken(data,start,end):
    raw=[w['text'] for s in data for w in s['words'] if words(w['text']) and start <= (w['start']+w['end'])/2 < end]
    text=' '.join(raw).strip()
    if text:
        text=text[0].upper()+text[1:]
        if text[-1] not in '.!?':text+='.'
    return text

audios={int(re.match(r'\d+-(\d+)',p.name)[1]):p for p in (ROOT/'Stage 1').glob('*.mp3')}
pdfs={int(re.match(r'\d+-(\d+)',p.name)[1]):p for p in (ROOT/'Stage 1').glob('*.pdf')}
audit=['# Stage 1 逐页复核','','无字书按画面对应旁白；有字页按正文对应旁白。TXT 中标注版本差异或需要试听的转写。',''];counts=Counter()
for n in range(1,61):
    original=pickle.loads((HERE/'cache'/'stage1_aligned'/f'{n:02}.pickle').read_bytes())
    small=HERE/'cache'/'stage1_small'/f'{n:02}.pickle'
    data=pickle.loads(small.read_bytes()) if small.exists() else None
    issues=[];items=[]
    if n<=12:
        items=pictures(n)
        for item in items:
            text,note=item['text'].split('\n',1)
            if data:
                second=spoken(data,item['start'],item['end'])
                if second and SequenceMatcher(None,norm(text),norm(second)).ratio()>=.60:item['text']=second+'\n'+note
                else:issues.append(f"{item['page']:03} 旁白转写待试听")
    else:
        alternative={p['page']:p for p in align(n,data)} if data else {}
        for p in original:
            if 'skip' in p:continue
            q=alternative.get(p['page'])
            if 'issue' in p or '待试听' in p.get('text',''):
                if q and 'start' in q and q.get('score',0)>=p.get('score',0):p=q
            if 'issue' in p:
                issues.append(f"{p['page']:03} 无法对应旁白");continue
            if '待试听' in p['text']:issues.append(f"{p['page']:03} 转写差异待试听")
            items.append(p)
    out=HERE/'final_stage1'/'Stage 1'/pdfs[n].stem
    for item in items:
        if item['end']-item['start']<.25:
            issues.append(f"{item['page']:03} 时长异常");continue
        encode((audios[n],out,item['page'],float(item['start']),float(item['end']),item['text']))
    counts['集']+=1;counts['切片']+=len(items);counts['待复核页']+=len(issues)
    if not issues:counts['无已发现问题集']+=1
    if n==21:issues.append('PDF 第二个故事没有对应录音（第 12–19 页）')
    audit.append(f'- {pdfs[n].name}：切片 {len(items)} 页'+('；'+'；'.join(issues) if issues else ''))
    print(n,len(items),len(issues),flush=True)
audit.extend(['','统计：'+'，'.join(f'{k} {v}' for k,v in counts.items())])
(HERE/'final_stage1'/'Stage 1'/'复核记录.md').write_text('\n'.join(audit)+'\n',encoding='utf-8')
print('TOTAL',dict(counts),flush=True)
