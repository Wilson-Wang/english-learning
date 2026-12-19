exec(open('Tools/littlefox-v3/asr.py').read().split('for s in')[0])
import json,sys
from littlefox_page_tools.reviewed_dialogue import NEIGHBORS
for name in sys.argv[1:]:
 for e in json.load(open('Tools/littlefox-v3/'+name+'.manifest'))['episodes']:
  for k,rs in e['pageSentences'].items():
   if not (name=='MagicMarker' and (int(e['id']),int(k)) in NEIGHBORS or any(r['end']-r['start']<.25 or len(r['text'].split())>(r['end']-r['start'])*6+1 for r in rs)):continue
   f=P('Tools/littlefox-v3/%s-%s-%03d.mp3'%(name,e['id'],int(k)))
   if not f.exists():f=next(P('../LittleFox',name,'page_audio').glob(e['id']+'*/page-%03d.mp3'%int(k)))
   print(e['id'],k,' '.join('%s:%g'%(w.word.strip(),w.end) for seg in m.transcribe(str(f),language='en',word_timestamps=True,beam_size=1)[0] for w in seg.words),flush=True)
