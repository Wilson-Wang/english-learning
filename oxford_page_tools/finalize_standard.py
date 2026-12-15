import argparse, os, re, shutil, pickle
from collections import Counter
from align import ROOT,HERE,prepare,match_pages,words
from boundaries import refine
from cut import check_edges,encode
from second_pass import overlay

def prior_choices(stage,pages,t,v):
    old=refine(pages,match_pages(pages,t,.2),t)
    chosen=[(m,t) for m in old]
    if stage>5:return chosen
    new=refine(pages,match_pages(pages,v,.2),v)
    passed=[]
    for i,(p,a,b) in enumerate(zip(pages,old,new)):
        ok=bool(p['tokens']) and check_edges(p,a,t) and a.get('coverage',0)>=.65
        improved=bool(p['tokens']) and not ok and check_edges(p,b,v) and b.get('coverage',0)>=.65
        if improved:chosen[i]=(b,v)
        passed.append(ok or improved)
    for i,(p,a,b) in enumerate(zip(pages,old,new)):
        if chosen[i][0] is not b:continue
        left=next((j for j in range(i-1,-1,-1) if passed[j] and 'start' in chosen[j][0]),None)
        right=next((j for j in range(i+1,len(pages)) if passed[j] and 'start' in chosen[j][0]),None)
        if (left is not None and b['start']<chosen[left][0]['end']-.18) or (right is not None and b['end']>chosen[right][0]['start']+.18):
            chosen[i]=(a,t);passed[i]=False
    return chosen

def story_start(stage,number):
    segments=pickle.loads((HERE/'cache'/'asr'/str(stage)/f'{number:02}.pickle').read_bytes())
    intro=' '.join(s['text'].lower() for s in segments if s['start']<22)
    return 28.0 if re.search(r'this story is called|when you hear|stage\s+[2-9]|written by|let.s read the story',intro) else 2.5

def edge_ok(page,m,transcript,minimum):
    if 'start' not in m or m['start']<minimum or m.get('coverage',0)<.60:return False
    ref=page['tokens']
    heard=[w['text'] for w in transcript if m['start'] <= (w['start']+w['end'])/2 < m['end']]
    def canonical(w):return {'mom':'mum','willf':'wilf','wilph':'wilf'}.get(w,w)
    ref=list(map(canonical,ref));heard=list(map(canonical,heard))
    if len(ref)<=2:return heard==ref
    return bool(heard) and heard[0]==ref[0] and heard[-1]==ref[-1]

def run(stage):
    folder=ROOT/f'Stage {stage}';audios={};pdfs={}
    for p in sorted(folder.iterdir()):
        if p.suffix.lower() not in ('.mp3','.pdf'):continue
        n=int(re.match(r'\d+-(\d+)',p.name)[1])
        if p.suffix.lower()=='.pdf':pdfs[n]=p
        elif n not in audios or p.name.split()[0].endswith(f'-{n:02}'):audios[n]=p
    dest=HERE/'final_standard'/f'Stage {stage}';dest.mkdir(parents=True,exist_ok=True)
    audit=[f'# Stage {stage} 逐页复核','','核对 PDF 正文与两轮语音识别的页首、页尾；待复核页不计为通过。无识别正文的插画页跳过。',''];counts=Counter()
    for n,pdf in sorted(pdfs.items()):
        pages,t=prepare(stage,n);v=overlay(stage,n,t)
        prior=prior_choices(stage,pages,t,v)
        minimum=story_start(stage,n)
        story=[w for w in v if w['start']>=minimum]
        adjusted=refine(pages,match_pages(pages,story,.2),story,edge_size=1)
        issues=[];passed=0;written=0
        for p,(old,old_t),new in zip(pages,prior,adjusted):
            if not p['tokens']:continue
            page=p['page'];base=HERE/'staging'/f'Stage {stage}'/pdf.stem/f'page-{page:03}'
            out=dest/pdf.stem;target=out/f'page-{page:03}'
            old_exists=base.with_suffix('.mp3').exists() and base.with_suffix('.txt').exists()
            old_ok=old_exists and edge_ok(p,old,old_t,minimum)
            new_ok=edge_ok(p,new,story,minimum)
            if old_ok:
                out.mkdir(parents=True,exist_ok=True)
                for ext in ('.mp3','.txt'):os.link(base.with_suffix(ext),target.with_suffix(ext))
                passed+=1;written+=1;continue
            usable='start' in new and new['start']>=minimum and new.get('coverage',0)>=.65 and new['end']-new['start']>=.35
            if usable:
                encode((audios[n],out,page,new['start'],new['end'],p['text']));written+=1
                if new_ok:passed+=1;counts['修复']+=1
                else:issues.append(f'{page:03} 页首尾待复核')
            else:issues.append(f'{page:03} 未切，文字与旁白匹配不足')
        counts.update({'集':1,'切片':written,'首尾匹配':passed,'待复核':sum('待复核' in x for x in issues),'未切':sum('未切' in x for x in issues)})
        if not issues:counts['无已发现问题集']+=1
        audit.append(f'- {pdf.name}：切片 {written} 页，首尾匹配 {passed} 页'+('；'+'；'.join(issues) if issues else ''))
    for n in sorted(set(audios)-set(pdfs)):audit.append(f'- 音频 {audios[n].name} 没有对应 PDF，未切。')
    audit.extend(['','统计：'+'，'.join(f'{k} {v}' for k,v in counts.items())])
    (dest/'复核记录.md').write_text('\n'.join(audit)+'\n',encoding='utf-8')
    print(stage,dict(counts),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('stages',type=int,nargs='+');args=parser.parse_args()
    for stage in args.stages:run(stage)
