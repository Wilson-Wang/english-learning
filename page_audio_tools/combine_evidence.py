#!/usr/bin/env python3
from journey_paths import DATA, WORK
"""Combine independent clip transcriptions while keeping unmatched words visible."""
import re
import pickle
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path
from auto_cut import words

ROOT=Path(__file__).resolve().parent.parent
DATA=DATA / 'page_audio'
TEMP=WORK


def normalized(text):
    text=text.lower().replace('’',"'")
    substitutions=[
      (r'\b(?:ba[\s-]*(?:jay|jae|je|jie)|bajay|bajae|baje|bar[\s-]*jay|bajé)\b','bajie'),
      (r'\b(?:wu|woo)[\s-]*(?:jing|ching|xing)\b','wujing'),
      (r'\bwu[\s-]*kong\b','wukong'),
      (r'\bguan[\s-]*yin\b','guanyin'),
      (r'\b(?:lao[\s-]*zi|laoza|lausa)\b','laozi'),
      (r'\byellow[\s-]*brows?\b','yellowbrows'),
      (r'\b(?:five\s+hundred|500)\b','fivehundred'),
      (r'\b(?:good[\s-]*bye|goodbye)\b','goodbye'),
      (r'\b(?:thunder[\s-]*clap|thunderclap)\b','thunderclap'),
      (r'\b(?:daoist|taoist)\b','daoist'),
      (r'\b(?:daoists|taoists)\b','daoists'),
      (r'\b(?:cymbals|symbols)\b','cymbals'),
      (r'\b(?:kou|koo|coo|coup)\b','kou'),
      (r'\b(?:subodhi|subodi|sabodi|saboni|sabote|suboti|subody)\b','subodhi'),
      (r'\b(?:gibbon|gibben|given)\b','gibbon'),
    ]
    for pattern,replacement in substitutions:text=re.sub(pattern,replacement,text)
    return words(text)


def main():
    evidence=defaultdict(list)
    paths=[TEMP/f'journey-{kind}-{part}.log' for kind in ('independent','remaining','chunks') for part in 'ab']
    paths += [TEMP/'journey-completed-recheck.log',TEMP/'journey-seven-recheck.log',TEMP/'journey-repair-a.log',TEMP/'journey-repair-b.log',TEMP/'journey-repair-remaining.log']
    for path in paths:
        for line in path.read_text().splitlines():
            m=re.match(r'(\d{3}) page-(\d{3}).*? \| (.*)',line)
            if m:evidence[int(m[1]),int(m[2])].append(m[3])
    # Source words count only when their timestamps fall entirely inside the
    # waveform-verified clip interval; this cannot fill a cut-off word from
    # elsewhere in the source.
    intervals={}
    for path in (TEMP/'journey-final-waveform2.log',TEMP/'journey-final-changed-waveform.log'):
        for line in path.read_text().splitlines():
            m=re.match(r'(\d+) page-(\d+) PASS strength=[\d.]+ start=([\d.]+)/[\d.]+ end=([\d.]+)/',line)
            if m:intervals[int(m[1]),int(m[2])]=(float(m[3]),float(m[4]))
    for ep in range(1,109):
        source=pickle.loads((TEMP/'journey-word-cache'/f'{ep:03}.pickle').read_bytes())
        for (episode,page),(start,end) in intervals.items():
            if episode!=ep:continue
            inside=[w['text'] for w in source if float(w['start'])>=start-.02 and float(w['end'])<=end+.02]
            evidence[ep,page].append(' '.join(inside))
    complete=[];partial=[]
    for folder in sorted(DATA.iterdir()):
        if not folder.is_dir():continue
        ep=int(folder.name[:3])
        for f in sorted(folder.glob('page-*.txt')):
            page=int(f.stem[-3:]);target=normalized(f.read_text());covered=set()
            for text in evidence[ep,page]:
                heard=normalized(text)
                for start,_,size in SequenceMatcher(None,target,heard,autojunk=False).get_matching_blocks():covered.update(range(start,start+size))
            missing=[(i,t) for i,t in enumerate(target) if i not in covered]
            if missing:partial.append((ep,page,missing,len(target)))
            else:complete.append((ep,page))
    print('complete',len(complete),'partial',len(partial),'episodes',len({n for n,_,_,_ in partial}))
    for ep,page,missing,total in partial:
        print(f'{ep:03} page-{page:03} {len(missing)}/{total}: '+ ' '.join(w for _,w in missing))

if __name__=='__main__':main()
