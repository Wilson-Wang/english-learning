from fox_paths import STAGING
import argparse
import pickle
from difflib import SequenceMatcher
from pathlib import Path
from faster_whisper import WhisperModel
from auto_cut import transcribe,words

parser=argparse.ArgumentParser()
parser.add_argument('series',choices=['MagicMarker','Cinderella'])
parser.add_argument('--start',type=int,default=1)
parser.add_argument('--end',type=int,default=999)
args=parser.parse_args()
root=STAGING/args.series
model=WhisperModel(str(Path.home()/'.cache/whisper/faster-whisper-base'),device='cpu',compute_type='int8',cpu_threads=4)
for folder in sorted(root.iterdir()):
    if not folder.is_dir() or not folder.name[:3].isdigit() or not args.start<=int(folder.name[:3])<=args.end:continue
    for mp3 in sorted(folder.glob('page-*.mp3')):
        ref=words(mp3.with_suffix('.txt').read_text())
        heard=[w['text'] for w in transcribe(model,mp3,False)]
        matches=SequenceMatcher(None,ref,heard,autojunk=False).get_matching_blocks()
        aligned=[(i+j,k+j) for i,k,n in matches for j in range(n)]
        score=len(aligned)/len(ref)
        head=bool(aligned and aligned[0][0]==0)
        tail=bool(aligned and aligned[-1][0]==len(ref)-1)
        print(f'{args.series} {folder.name[:3]} {mp3.stem[-3:]} {score:.3f} {int(head)}{int(tail)} | '+ ' '.join(heard),flush=True)
