#!/usr/bin/env python3
"""Compare uncertain clip edges with independently transcribed source context."""
import argparse
import os
import pickle
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np
import torch
import whisper
from scipy.signal import fftconvolve
from auto_cut import words, read_pages, match_pages
from repair_edges import decoded, metrics

DATA=Path(__file__).resolve().parent.parent/'JourneyToTheWest'


def main():
    p=argparse.ArgumentParser();p.add_argument('episode',type=int);p.add_argument('page',type=int);args=p.parse_args()
    n=args.episode;stem=f'page-{args.page:03}'
    pdf=next((DATA/'pdf').glob(f'{n:03}_*.pdf'));source=next((DATA/'mp3').glob(f'lv05-{n:03}_*.mp3'));folder=DATA/'page_audio'/pdf.stem;clip=folder/f'{stem}.mp3'
    target=words((folder/f'{stem}.txt').read_text(encoding='utf-8'))
    pages=read_pages(pdf);cache=Path('/private/tmp/journey-word-cache')/f'{n:03}.pickle'
    item=match_pages(pages,pickle.loads(cache.read_bytes()),.2)[args.page-1]
    origin=max(0.,float(item['start'])-40);src=decoded(source,origin,float(item['end']-item['start'])+80);audio=decoded(clip)
    corr=fftconvolve(src,audio[::-1],mode='valid');idx=int(np.argmax(corr));strength=float(corr[idx]/np.dot(audio,audio))
    if strength<.85:raise ValueError(f'waveform correlation {strength:.3f}')
    start=origin+idx/8000;end=start+len(audio)/8000
    torch.set_num_threads(2);model=whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'),device='cpu')
    old_text=model.transcribe(str(clip),language='en',fp16=False,verbose=None)['text'];old=metrics(target,old_text)
    print('baseline',round(start,2),round(end,2),old,flush=True)
    wav=Path('/private/tmp')/f'journey-context-{os.getpid()}.wav';new_start=start;new_end=end
    for edge,missing in (('start',old[1]>0),('end',old[2]<len(target)-1)):
        if not missing:continue
        around=start if edge=='start' else end;begin=max(0.,around-8);length=16
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(begin),'-i',str(source),'-t',str(length),'-ac','1','-ar','16000',str(wav)],check=True)
        result=model.transcribe(str(wav),language='en',fp16=False,word_timestamps=True,verbose=None)
        heard=[]
        for seg in result['segments']:
            for w in seg['words']:
                for token in words(w['word']):heard.append((token,begin+w['start'],begin+w['end']))
        ref=target[:5] if edge=='start' else target[-5:];refstr=''.join(ref);candidates=[]
        for a in range(len(heard)):
            for size in range(3,8):
                b=a+size
                if b>len(heard):break
                chunk=heard[a:b];chunkstr=''.join(x[0] for x in chunk)
                ratio=SequenceMatcher(None,refstr,chunkstr,autojunk=False).ratio()
                if ratio>=.78 and chunk[0][1] <= around+4 and chunk[-1][2] >= around-4:
                    candidates.append((ratio,-abs((chunk[0][1] if edge=='start' else chunk[-1][2])-around),chunk))
        if not candidates:
            print(edge,'no context match',flush=True);continue
        score,_,chunk=max(candidates,key=lambda x:(x[0],x[1]))
        candidate=(chunk[0][1]-.2 if edge=='start' else chunk[-1][2]+.2)
        print(edge,'source phrase', ' '.join(x[0] for x in chunk),'score',round(score,2),'boundary',round(candidate,2),flush=True)
        if edge=='start' and candidate<start-.08:new_start=max(0.,candidate)
        if edge=='end' and candidate>end+.08:new_end=candidate
    if new_start==start and new_end==end:
        print('UNCHANGED',flush=True);return
    candidate=Path('/private/tmp')/f'journey-context-{os.getpid()}.mp3'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(new_start),'-i',str(source),'-t',str(new_end-new_start),'-map','0:a:0','-af','asetnsamples=n=1152:p=1','-c:a','libmp3lame','-q:a','3',str(candidate)],check=True)
    result=model.transcribe(str(candidate),language='en',fp16=False,verbose=None);new=metrics(target,result['text'])
    before=SequenceMatcher(None,''.join(target),''.join(words(old_text)),autojunk=False).ratio();after=SequenceMatcher(None,''.join(target),''.join(words(result['text'])),autojunk=False).ratio()
    print('candidate',round(new_start,2),round(new_end,2),new,'character score',round(before,3),'->',round(after,3),flush=True)
    if after>before+.003 and new[1]<=old[1] and new[2]>=old[2]:
        clip.write_bytes(candidate.read_bytes());print('UPDATED',flush=True)
    else:print('UNCHANGED: no clear improvement',flush=True)
    wav.unlink(missing_ok=True);candidate.unlink(missing_ok=True)

if __name__=='__main__':main()
