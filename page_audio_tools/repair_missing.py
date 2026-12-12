#!/usr/bin/env python3
"""Recover longer missing page edges using independent word timestamps."""
import argparse
import os
import pickle
import subprocess
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np
import torch
import whisper
from scipy.signal import fftconvolve
from auto_cut import words, read_pages, match_pages
from repair_edges import decoded, metrics

DATA = Path(__file__).resolve().parent.parent/'JourneyToTheWest'


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('episode',type=int)
    parser.add_argument('page',type=int)
    args=parser.parse_args()
    n=args.episode
    pdf=next((DATA/'pdf').glob(f'{n:03}_*.pdf'))
    source=next((DATA/'mp3').glob(f'lv05-{n:03}_*.mp3'))
    folder=DATA/'page_audio'/pdf.stem
    clip=folder/f'page-{args.page:03}.mp3'
    target=words((folder/f'page-{args.page:03}.txt').read_text())
    pages=read_pages(pdf)
    cache=Path('/private/tmp/journey-word-cache')/f'{n:03}.pickle'
    item=match_pages(pages,pickle.loads(cache.read_bytes()),.2)[args.page-1]
    origin=max(0.,float(item['start'])-40)
    src=decoded(source,origin,float(item['end']-item['start'])+80)
    current=decoded(clip)
    corr=fftconvolve(src,current[::-1],mode='valid')
    idx=int(np.argmax(corr)); strength=float(corr[idx]/np.dot(current,current))
    if strength<.85: raise ValueError(f'waveform correlation {strength:.3f}')
    start=origin+idx/8000;end=start+len(current)/8000
    torch.set_num_threads(3)
    model=whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'),device='cpu')
    old_text=model.transcribe(str(clip),language='en',fp16=False,verbose=None)['text']
    old=metrics(target,old_text)
    print('current',round(start,2),round(end,2),'coverage/edges',old,flush=True)
    candidates=[]
    wav=Path('/private/tmp')/f'journey-missing-{os.getpid()}.wav'
    for back in (35,25,15):
        begin=max(0.,start-back)
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(begin),'-i',str(source),'-t','20','-ac','1','-ar','16000',str(wav)],check=True)
        result=model.transcribe(str(wav),language='en',fp16=False,word_timestamps=True,verbose=None)
        heard=[]
        for segment in result['segments']:
            for w in segment['words']:
                for token in words(w['word']):heard.append((token,begin+w['start'],begin+w['end']))
        blocks=SequenceMatcher(None,target[:min(len(target),35)],[x[0] for x in heard],autojunk=False).get_matching_blocks()
        for ref,aud,size in blocks:
            if size>=3 and ref<old[1]:
                candidates.append((ref,-size,max(0.,heard[aud][1]-.25-.35*ref),size))
    if not candidates:
        print('unresolved: no matching early phrase',flush=True);return
    ref,_,new_start,size=min(candidates)
    if new_start>=start-.15:
        print('unresolved: no earlier start',flush=True);return
    candidate=Path('/private/tmp')/f'journey-missing-{os.getpid()}.mp3'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(new_start),'-i',str(source),'-t',str(end-new_start),'-map','0:a:0','-af','asetnsamples=n=1152:p=1','-c:a','libmp3lame','-q:a','3',str(candidate)],check=True)
    new_text=model.transcribe(str(candidate),language='en',fp16=False,verbose=None)['text']
    new=metrics(target,new_text)
    print('candidate',round(new_start,2),'coverage/edges',new,'matched phrase',ref,size,flush=True)
    if new[0]>=old[0]+.03 and new[1]<old[1] and new[2]>=old[2]:
        clip.write_bytes(candidate.read_bytes());print('UPDATED',flush=True)
    else: print('unresolved: recognition did not improve enough',flush=True)
    wav.unlink(missing_ok=True);candidate.unlink(missing_ok=True)

if __name__=='__main__':main()
