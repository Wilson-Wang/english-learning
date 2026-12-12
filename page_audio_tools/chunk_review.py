#!/usr/bin/env python3
"""Review uncertain clips in overlapping windows to avoid missed speech."""
import argparse,os,re,subprocess
from difflib import SequenceMatcher
from pathlib import Path
import torch,whisper
from auto_cut import words

DATA=Path(__file__).resolve().parent.parent/'JourneyToTheWest'


def main():
    p=argparse.ArgumentParser();p.add_argument('--start',type=int,required=True);p.add_argument('--end',type=int,required=True);args=p.parse_args()
    items=set()
    for kind in ('independent','remaining'):
        for suffix in 'ab':
            for line in Path(f'/private/tmp/journey-{kind}-{suffix}.log').read_text().splitlines():
                m=re.match(r'(\d{3}) (page-\d{3}) REVIEW ',line)
                if m and args.start<=int(m[1])<=args.end:items.add((int(m[1]),m[2]))
    torch.set_num_threads(4);model=whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'),device='cpu')
    wav=Path('/private/tmp')/f'journey-chunk-{os.getpid()}.wav'
    for ep,stem in sorted(items):
        folder=next((DATA/'page_audio').glob(f'{ep:03}_*'));clip=folder/f'{stem}.mp3';target=words((folder/f'{stem}.txt').read_text())
        duration=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(clip)]))
        found=[];start=0.
        while start<duration:
            subprocess.run(['ffmpeg','-v','error','-y','-ss',str(start),'-i',str(clip),'-t','10','-ac','1','-ar','16000',str(wav)],check=True)
            result=model.transcribe(str(wav),language='en',fp16=False,word_timestamps=True,verbose=None)
            for segment in result['segments']:
                for item in segment['words']:
                    for token in words(item['word']):found.append((start+(item['start']+item['end'])/2,token,item['probability']))
            start+=8
        found.sort();heard=[]
        for t,word,prob in found:
            duplicate=next((i for i in range(len(heard)-1,max(-1,len(heard)-8),-1) if heard[i][1]==word and abs(heard[i][0]-t)<.65),None)
            if duplicate is None:heard.append((t,word,prob))
            elif prob>heard[duplicate][2]:heard[duplicate]=(t,word,prob)
        heard.sort();tokens=[x[1] for x in heard]
        blocks=SequenceMatcher(None,target,tokens,autojunk=False).get_matching_blocks();aligned=[(a+i,b+i) for a,b,n in blocks for i in range(n)]
        coverage=len(aligned)/len(target);first=bool(aligned and aligned[0][0]==0);last=bool(aligned and aligned[-1][0]==len(target)-1)
        status='PASS' if coverage>=.90 and first and last else 'REVIEW'
        print(f'{ep:03} {stem} {status} {coverage:.3f} {int(first)}{int(last)} | '+ ' '.join(tokens),flush=True)
    wav.unlink(missing_ok=True)

if __name__=='__main__':main()
