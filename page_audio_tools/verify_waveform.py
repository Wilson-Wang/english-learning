#!/usr/bin/env python3
"""Verify each clip is drawn from the original and covers aligned words."""
import pickle
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from scipy.signal import fftconvolve
from auto_cut import read_pages, match_pages
from repair_edges import decoded
from reviewed_boundaries import apply_reviewed_boundaries

DATA=Path(__file__).resolve().parent.parent/'JourneyToTheWest'
parser=argparse.ArgumentParser();parser.add_argument('--select',type=Path);args=parser.parse_args()
selected={tuple(map(int,line.split())) for line in args.select.read_text().splitlines()} if args.select else None
items=[]
for n in range(1,109):
    if selected is not None and not any(e==n for e,_ in selected):continue
    pdf=next((DATA/'pdf').glob(f'{n:03}_*.pdf'))
    source=next((DATA/'mp3').glob(f'lv05-{n:03}_*.mp3'))
    pages=read_pages(pdf)
    cache=Path('/private/tmp/journey-word-cache')/f'{n:03}.pickle'
    matches=match_pages(pages,pickle.loads(cache.read_bytes()),.2)
    apply_reviewed_boundaries(n, matches)
    for page,item in zip(pages,matches):
        if item['status'] in {'matched','review'} and (selected is None or (n,page['page']) in selected):
            clip=DATA/'page_audio'/pdf.stem/f'page-{page["page"]:03}.mp3'
            items.append((n,page['page'],source,clip,float(item['start']),float(item['end'])))


def check(row):
    n,p,source,clip,expected_start,expected_end=row
    origin=max(0.,expected_start-40)
    x=decoded(source,origin,expected_end-expected_start+80)
    y=decoded(clip)
    if not len(y) or len(x)<len(y):return f'{n:03} page-{p:03} REVIEW window'
    corr=fftconvolve(x,y[::-1],mode='valid');i=int(np.argmax(corr));strength=float(corr[i]/np.dot(y,y))
    actual=origin+i/8000;end=actual+len(y)/8000
    status='PASS' if strength>=.85 and actual<=expected_start+.15 and end>=expected_end-.15 else 'REVIEW'
    return f'{n:03} page-{p:03} {status} strength={strength:.3f} start={actual:.3f}/{expected_start:.3f} end={end:.3f}/{expected_end:.3f}'

with ThreadPoolExecutor(max_workers=4) as pool:
    for line in pool.map(check,items):print(line,flush=True)
