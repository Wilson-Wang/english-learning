exec(open('Tools/littlefox-v3/asr.py').read().split('for s in')[0])
import sys
for s in sys.argv[1:]:
 f=next(P('../LittleFox').glob(s[0]+'*/mp3/'+s[1:]+'*.mp3'))
 print(s,' '.join('%s:%g'%(w.word.strip(),w.end) for seg in m.transcribe(str(f),language='en',word_timestamps=True,beam_size=1)[0] for w in seg.words),flush=True)
