from a import *
import numpy as np
from faster_whisper.audio import decode_audio
for k,(_,f) in books.items():
 if P(k+'.sil').exists():continue
 a=decode_audio(f);db=20*np.log10(np.std(a[:len(a)//320*320].reshape(-1,320),axis=1)+1e-8);i=np.where(db>max(-48,np.percentile(db,90)-26))[0]
 P(k+'.sil').write_text(json.dumps([len(a)/16000,[[int(i[j])/50,int(v)/50] for j,v in enumerate(np.diff(i)) if v>8]]))
