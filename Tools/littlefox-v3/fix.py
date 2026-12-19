from pathlib import Path as P
import json,re,sys,numpy as np
from faster_whisper import WhisperModel
from faster_whisper.tokenizer import Tokenizer
from faster_whisper.audio import decode_audio,pad_or_trim
from page_audio_tools.speech_windows import features,windows
from littlefox_page_tools.refine_sentences import DIALOGUE,NEIGHBORS,BAT_CUTS,recut,ANCHORS
model=WhisperModel(str(next((P.home()/'.cache/huggingface/hub/models--Systran--faster-whisper-base/snapshots').iterdir())),device='cpu',compute_type='int8',cpu_threads=3)
tok=Tokenizer(model.hf_tokenizer,True,task='transcribe',language='en')
for name in sys.argv[1:]:
 for mp in sorted(P('../LittleFox',name,'page_audio').glob('*/page-*.mp3')):
  key=int(mp.parent.name[:3]),int(mp.stem[-3:])
  dest=P('Tools/littlefox-v3')/(name+'-%03d-%03d.json'%key)
  if key not in ANCHORS.get(name,{}) and not(name=='MagicMarker' and key in [(68,6),(68,8)]):continue
  s=' '.join(mp.with_suffix('.txt').read_text().replace('*',' ').split()).replace('thinkit’s','think it’s').replace('theysense','they sense')
  s=re.sub(r'([.!?][”"]?)(?=[A-Z“])',r'\1 ',s)
  ss=[x for x in re.split(r'(?<!Mr\.)(?<!Dr\.)(?<=[.!?])\s+(?=[A-Z“"])|(?<=[.!?][”"])\s+(?=[A-Z“"])',s) if re.search('[a-zA-Z0-9]',x)]
  if name=='BatAndFriends' and key==(55,5) and len(ss)>2:ss[1],ss[2]=ss[2],ss[1]
  if name=='MagicMarker' and key==(23,3):ss.reverse()
  try:
   a=decode_audio(str(mp)); dur=len(a)/16000
   f=model.feature_extractor(a,padding=0)
   n=min(2970,f.shape[-1]);f=f[:,np.linspace(0,f.shape[-1]-1,n).astype(int)]
   chunks=[tok.encode(' '+s.replace('“','"').replace('”','"').replace('’',"'")) for s in ss]
   res=model.model.align(model.encode(pad_or_trim(f)),tok.sot_sequence,[sum(chunks,[])],n,median_filter_width=7)[0]
   x,y=np.array(res.alignments).T
   times=y[np.diff(x,prepend=-1)>0]*2*dur/n
   rows=[];i=0
   for s,ts in zip(ss,chunks):
    b=times[i];i+=len(ts);rows.append(dict(text=s,start=float(b),end=float(times[i])))
   if name=='MagicMarker' and key==(68,6):rows.insert(5,dict(text='',start=0,end=0))
   if name=='MagicMarker' and key==(68,8):rows.insert(0,dict(text='',start=0,end=0))
   signal=features(mp.read_bytes())
   if name=='MagicMarker' and key in DIALOGUE.keys()|NEIGHBORS.keys() or name=='BatAndFriends' and key in BAT_CUTS:
    rows,signal,_=recut(name,key,rows,dest.with_suffix('.mp3'))
   if False and len(ANCHORS.get(name,{}).get(key,[]))==len(rows):
    for r,(b,e) in zip(rows,ANCHORS[name][key]):r.update(start=b,end=e)
   final,issues=windows(rows,signal,oxford=name=='MagicMarker' and key in DIALOGUE)
   dest.write_text(json.dumps([final,issues],ensure_ascii=False))
  except Exception as e:print(mp,e,ss,flush=True)
