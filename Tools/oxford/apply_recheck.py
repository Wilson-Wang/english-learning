import argparse, os, re
from collections import Counter
from pathlib import Path
from align import ROOT, HERE, prepare, match_pages
from boundaries import refine
from cut import check_edges, encode
from second_pass import overlay

def run(stage, write):
    folder=ROOT/f'Stage {stage}'; audios={}
    for p in sorted(folder.iterdir()):
        if p.suffix.lower()=='.mp3':
            n=int(re.match(r'\d+-(\d+)',p.name)[1])
            if n not in audios or p.name.split()[0].endswith(f'-{n:02}'):audios[n]=p
    counts=Counter(); audit=[f'# Stage {stage} 逐页复核','',
        '以 PDF 扫描正文和两轮语音识别核对页首、页尾。待复核页未计为通过。无识别文字页需结合原 PDF 判断。','']
    for pdf in sorted(folder.glob('*.pdf')):
        n=int(re.match(r'\d+-(\d+)',pdf.name)[1]);pages,t=prepare(stage,n);v=overlay(stage,n,t)
        old=refine(pages,match_pages(pages,t,.2),t);new=refine(pages,match_pages(pages,v,.2),v)
        chosen=[]; passed=[]
        for p,a,b in zip(pages,old,new):
            ok=bool(p['tokens']) and check_edges(p,a,t) and a.get('coverage',0)>=.65
            improved=bool(p['tokens']) and not ok and check_edges(p,b,v) and b.get('coverage',0)>=.65
            chosen.append(b if improved else a);passed.append(ok or improved)
        # A repaired cut must not cross a previously accepted neighbor.
        for i,(p,a,b) in enumerate(zip(pages,old,new)):
            if chosen[i] is not b:continue
            left=next((j for j in range(i-1,-1,-1) if passed[j] and 'start' in chosen[j]),None)
            right=next((j for j in range(i+1,len(pages)) if passed[j] and 'start' in chosen[j]),None)
            if (left is not None and b['start']<chosen[left]['end']-.18) or (right is not None and b['end']>chosen[right]['start']+.18):
                chosen[i]=a;passed[i]=False
        issues=[];book_pass=0;book_cut=0
        for p,a,b,c,ok in zip(pages,old,new,chosen,passed):
            if not p['tokens']:continue
            exists='start' in a and a.get('coverage',0)>=.65 and a['end']-a['start']>=.35
            valid='start' in c and c.get('coverage',0)>=.65 and c['end']-c['start']>=.35
            if ok and valid:
                book_pass+=1
                if c is b:
                    counts['修复']+=1
                    if write:
                        temp=HERE/'repair_tmp'/f'Stage {stage}'/pdf.stem
                        encode((audios[n],temp,p['page'],c['start'],c['end'],p['text']))
                        target=HERE/'staging'/f'Stage {stage}'/pdf.stem
                        target.mkdir(parents=True,exist_ok=True)
                        for ext in ('.mp3','.txt'):
                            os.replace((temp/f"page-{p['page']:03}").with_suffix(ext),(target/f"page-{p['page']:03}").with_suffix(ext))
                book_cut+=1
            elif valid:
                book_cut+=1;issues.append(f"{p['page']:03} 待复核")
            else:issues.append(f"{p['page']:03} 未切")
        counts.update({'集':1,'已切':book_cut,'首尾匹配':book_pass,'待复核':sum('待复核' in x for x in issues),'未切':sum('未切' in x for x in issues)})
        if not issues:counts['无已发现问题集']+=1
        audit.append(f'- {pdf.name}：首尾匹配 {book_pass} 页，已切 {book_cut} 页'+('；'+'；'.join(issues) if issues else ''))
    audit.extend(['','统计：'+'，'.join(f'{k} {v}' for k,v in counts.items())])
    if write:(HERE/'staging'/f'Stage {stage}'/'复核记录.md').write_text('\n'.join(audit)+'\n',encoding='utf-8')
    print(stage,dict(counts),flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('stages',type=int,nargs='+');p.add_argument('--write',action='store_true');a=p.parse_args()
    for s in a.stages:run(s,a.write)
