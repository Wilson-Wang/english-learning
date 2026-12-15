from fox_paths import STAGING
import argparse
import itertools
import json
import re
import subprocess
from pathlib import Path
import numpy as np
import onnxruntime as ort

model_dir=Path('/private/tmp/journey-wav2vec2')
config=ort.SessionOptions()
config.intra_op_num_threads=4
config.inter_op_num_threads=1
m=ort.InferenceSession(str(model_dir/'model.onnx'),sess_options=config,providers=['CPUExecutionProvider'])
vocab={i:s for s,i in json.loads((model_dir/'vocab').read_text()).items()}
inputs={x.name:x.type for x in m.get_inputs()}
def transcribe(src,a,b):
 cmd=['ffmpeg','-v','error','-ss',str(a),'-i',str(src)]
 if b is not None:cmd+=['-t',str(round(b-a,4))]
 data=np.frombuffer(subprocess.check_output(cmd+['-ac','1','-ar','16000','-f','f32le','pipe:1']),dtype=np.float32)
 data=(data-data.mean())/np.sqrt(data.var()+1e-7)
 feed={'input_values':data[None]}
 if 'attention_mask' in inputs:feed['attention_mask']=np.ones((1,len(data)),dtype=np.int64)
 logits=m.run(None,feed)[0][0]
 tokens=[]
 cursor=0
 for idx,seq in itertools.groupby(np.argmax(logits,axis=-1)):
  step=len(list(seq))
  item=vocab[int(idx)]
  if not item.startswith('<'):tokens.append((item,cursor,cursor+step))
  cursor+=step
 word=[]
 for token,start,end in tokens+[('|',0,0)]:
  if token=='|':
   if word:
    yield ''.join(c for c,i,j in word).lower(),a+word[0][1]*.02,a+word[-1][2]*.02+.025
    word=[]
  else:word.append((token,start,end))

from difflib import SequenceMatcher
import sys
sys.path.insert(0,'page_audio_tools')
from auto_cut import words
series=sys.argv[1]
root=STAGING/series
for folder in sorted(root.iterdir()):
 if not folder.name[:3].isdigit(): continue
 for f in sorted(folder.glob('page-*.mp3')):
  target=words(f.with_suffix('.txt').read_text())
  heard=words(' '.join(w for w,_,_ in transcribe(f,0,None)))
  pairs=[(a+i,b+i) for a,b,n in SequenceMatcher(None,target,heard,autojunk=False).get_matching_blocks() for i in range(n)]
  cov=len(pairs)/len(target)
  head=bool(pairs and pairs[0][0]==0);tail=bool(pairs and pairs[-1][0]==len(target)-1)
  print(f'{series} {folder.name[:3]} {f.stem[-3:]} {cov:.3f} {int(head)}{int(tail)} | '+ ' '.join(heard),flush=True)
