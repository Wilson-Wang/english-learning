import argparse, re, subprocess
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from align import ROOT, HERE, prepare, match_pages
from boundaries import refine

def check_edges(page, match, transcript):
    if 'start' not in match: return False
    heard=[w['text'] for w in transcript if match['start'] <= (w['start']+w['end'])/2 < match['end']]
    ref=page['tokens']; size=min(2,len(ref))
    return len(heard)>=size and heard[:size]==ref[:size] and heard[-size:]==ref[-size:]

def encode(job):
    source, target, page, start, end, text = job
    target.mkdir(parents=True,exist_ok=True)
    base=target/f'page-{page:03}'
    if base.with_suffix('.mp3').exists() or base.with_suffix('.txt').exists(): raise FileExistsError(base)
    subprocess.run(['ffmpeg','-v','error','-n','-ss',str(start),'-i',str(source),'-t',str(round(end-start,3)),'-map','0:a:0','-af','asetnsamples=n=1152:p=1','-c:a','libmp3lame','-q:a','3',str(base.with_suffix('.mp3'))],check=True)
    base.with_suffix('.txt').write_text(text+'\n',encoding='utf-8')

def run(stage, write):
    folder=ROOT/f'Stage {stage}'; audios={}
    for p in sorted(folder.iterdir()):
        if p.suffix.lower()=='.mp3':
            n=int(re.match(r'\d+-(\d+)',p.name)[1])
            if n not in audios or p.name.split()[0].endswith(f'-{n:02}'): audios[n]=p
    counts=Counter(); audit=[f'# Stage {stage} 逐页复核', '', '核对依据：PDF 扫描识别与原录音语音识别的页首、页尾词；待复核页未计为通过。无识别文字页需结合原 PDF 判断。', '']
    with ThreadPoolExecutor(max_workers=4) as pool:
        for pdf in sorted(folder.glob('*.pdf')):
            n=int(re.match(r'\d+-(\d+)',pdf.name)[1]); pages, transcript=prepare(stage,n)
            matches=refine(pages,match_pages(pages,transcript,.2),transcript)
            jobs=[]; issues=[]; passed=0; skipped=0
            for page,m in zip(pages,matches):
                if not page['tokens']:
                    skipped+=1;continue
                if 'start' not in m or m.get('coverage',0)<.65 or m['end']-m['start']<.35:
                    issues.append(f"{page['page']:03} 未切：文字与录音匹配不足");counts['未切']+=1;continue
                if check_edges(page,m,transcript): passed+=1
                else:
                    issues.append(f"{page['page']:03} 页首尾待复核");counts['待复核']+=1
                jobs.append((audios[n],HERE/'staging'/f'Stage {stage}'/pdf.stem,page['page'],m['start'],m['end'],page['text']))
            if write: list(pool.map(encode,jobs))
            counts.update({'集':1,'已切':len(jobs),'首尾匹配':passed,'无文字跳过':skipped})
            if not issues: counts['无已发现问题集']+=1
            audit.append(f"- {pdf.name}：已切 {len(jobs)} 页，首尾匹配 {passed} 页"+('；'+ '；'.join(issues) if issues else ''))
            print(stage,n,len(jobs),passed,len(issues),flush=True)
    audit.extend(['', '统计：'+ '，'.join(f'{k} {v}' for k,v in counts.items())])
    if write:
        (HERE/'staging'/f'Stage {stage}'/'复核记录.md').write_text('\n'.join(audit)+'\n',encoding='utf-8')
    print('TOTAL',stage,dict(counts),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('stages',type=int,nargs='+');parser.add_argument('--write',action='store_true');args=parser.parse_args()
    for stage in args.stages: run(stage,args.write)
