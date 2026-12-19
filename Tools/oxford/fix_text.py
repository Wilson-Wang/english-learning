import os,re
from difflib import SequenceMatcher
from align import ROOT,HERE,prepare,TOKEN,words

dictionary={w.lower() for w in open('/usr/share/dict/words',encoding='utf-8')}
for stage in range(2,10):
    count=0
    for pdf in (ROOT/f'Stage {stage}').glob('*.pdf'):
        n=int(re.match(r'\d+-(\d+)',pdf.name)[1]);old,t=prepare(stage,n);new,_=prepare(stage,n,better=True)
        vocab={w['text'] for w in t}
        for a,b in zip(old,new):
            path=HERE/'final_standard'/f'Stage {stage}'/pdf.stem/f"page-{a['page']:03}.txt"
            if not path.exists() or path.read_text(encoding='utf-8').strip()!=a['text']:continue
            x,y=a['tokens'],b['tokens']
            if len(x)!=len(y) or not x:continue
            replacements={}
            for i,(u,v) in enumerate(zip(x,y)):
                if u==v or v not in vocab:continue
                known=(stage,n,a['page'],u,v) in {(9,1,6,'mop','map')}
                if known or (u not in dictionary and SequenceMatcher(None,u,v).ratio()>=.65):replacements[i]=v
            if not replacements:continue
            index=0
            def replace(m):
                global index
                value=replacements.get(index);index+=1
                if value is None:return m[0]
                return value.capitalize() if m[0][0].isupper() else value
            text=TOKEN.sub(replace,a['text']);tmp=path.with_suffix('.tmp');tmp.write_text(text+'\n',encoding='utf-8');os.replace(tmp,path);count+=1
    print(stage,count,flush=True)
