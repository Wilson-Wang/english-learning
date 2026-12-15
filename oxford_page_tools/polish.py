import os,re,sys
from collections import Counter
from align import ROOT,HERE,prepare,match_pages
from boundaries import refine
from cut import encode
from second_pass import overlay
from finalize_standard import story_start,prior_choices,edge_ok

ALIASES={'wilf':{'will','wolf','wulf','wilph','willf','wylf'},'anneena':{'anina','annina','anina'},
         'nadim':{'nadine','nadeem'},'barked':{'bart','bark'},'chip':{'ship'},'said':{'set','send'}}

def normalize(pages,transcript):
    refs=[w for p in pages for w in p['tokens']]
    vocab=set(refs);pairs=set(zip(refs,refs[1:]));out=[]
    for i,w in enumerate(transcript):
        token=w['text'];fixed='mum' if token=='mom' and 'mum' in vocab else token
        for name,variants in ALIASES.items():
            if name not in vocab or token not in variants:continue
            prev=transcript[i-1]['text'] if i else '';nxt=transcript[i+1]['text'] if i+1<len(transcript) else ''
            if (prev,name) in pairs or (name,nxt) in pairs:fixed=name;break
        out.append(dict(w,text=fixed))
    return out

for stage in map(int,sys.argv[1:]):
    dest=HERE/'final_standard'/f'Stage {stage}';audit=dest/'复核记录.md'
    lines=audit.read_text(encoding='utf-8').splitlines();lookup={}
    for i,line in enumerate(lines):
        if line.startswith('- ') and '：' in line:lookup[line[2:].split('：',1)[0]]=i
    folder=ROOT/f'Stage {stage}';audio={}
    for f in sorted(p for p in folder.iterdir() if p.suffix.lower()=='.mp3'):
        n=int(re.match(r'\d+-(\d+)',f.name)[1])
        if n not in audio or f.name.split()[0].endswith(f'-{n:02}'):audio[n]=f
    counts=Counter()
    for pdf in sorted(folder.glob('*.pdf')):
        index=lookup[pdf.name];line=lines[index];pending=set(map(int,re.findall(r'(\d+) (?:页首尾待复核|未切)',line)))
        if not pending:continue
        n=int(re.match(r'\d+-(\d+)',pdf.name)[1]);legacy,t=prepare(stage,n);v=overlay(stage,n,t)
        prior=prior_choices(stage,legacy,t,v);minimum=story_start(stage,n)
        pages,_=prepare(stage,n,better=True)
        story=normalize(pages,[w for w in overlay(stage,n,t,conservative=True) if w['start']>=minimum])
        matches=refine(pages,match_pages(pages,story,.2),story,1)
        original=refine(legacy,match_pages(legacy,[w for w in v if w['start']>=minimum],.2),[w for w in v if w['start']>=minimum],1)
        current=[]
        for p,(old,old_t),new in zip(legacy,prior,original):
            current.append(old if edge_ok(p,old,old_t,minimum) else new)
        for i,(p,m) in enumerate(zip(pages,matches)):
            page=p['page']
            if page not in pending or not edge_ok(p,m,story,minimum):continue
            left=next((j for j in range(i-1,-1,-1) if 'start' in current[j] and pages[j]['tokens']),None)
            right=next((j for j in range(i+1,len(pages)) if 'start' in current[j] and pages[j]['tokens']),None)
            if (left is not None and m['start']<current[left]['end']-.2) or (right is not None and m['end']>current[right]['start']+.2):continue
            out=dest/pdf.stem;temp=HERE/'polish_tmp'/f'Stage {stage}'/pdf.stem
            encode((audio[n],temp,page,m['start'],m['end'],p['text']))
            out.mkdir(parents=True,exist_ok=True)
            for ext in ('.mp3','.txt'):os.replace((temp/f'page-{page:03}').with_suffix(ext),(out/f'page-{page:03}').with_suffix(ext))
            line=re.sub(r'；'+f'{page:03} (?:页首尾待复核|未切[^；]*)','',line)
            current[i]=m;counts['复核修复']+=1
        lines[index]=line
    output=lines[:4]
    for line in lines[4:]:
        if line.startswith('- ') and '：' not in line:output.append(line);continue
        if not line.startswith('- '):continue
        name=line[2:].split('：',1)[0];pdf=folder/name
        if not pdf.exists():output.append(line);continue
        files=list((dest/pdf.stem).glob('*.mp3'));issues=line.split('；')[1:]
        pending=sum('页首尾待复核' in x or '转写待复核' in x for x in issues);missing=sum('未切' in x for x in issues)
        counts.update({'集':1,'切片':len(files),'首尾匹配':len(files)-pending,'待复核':pending,'未切':missing})
        output.append(f'- {name}：切片 {len(files)} 页，首尾匹配 {len(files)-pending} 页'+('；'+'；'.join(issues) if issues else ''))
    output.extend(['','统计：'+'，'.join(f'{k} {v}' for k,v in counts.items())])
    audit.write_text('\n'.join(output)+'\n',encoding='utf-8')
    print(stage,dict(counts),flush=True)
