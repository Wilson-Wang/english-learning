from pathlib import Path as P
from faster_whisper import WhisperModel
m=WhisperModel(str(next((P.home()/'.cache/huggingface/hub/models--Systran--faster-whisper-base/snapshots').iterdir())),device='cpu',compute_type='int8',cpu_threads=3)
for s in ['BatAndFriends/page_audio/001*/page-005','BatAndFriends/page_audio/037*/page-002','MagicMarker/page_audio/037*/page-007','MagicMarker/mp3/037*','JourneyToTheWest/page_audio/044*/page-008']:
 f=next(P('../LittleFox').glob(s+'.mp3'));print(s,[(w.word,round(w.start,1),round(w.end,1)) for seg in m.transcribe(str(f),language='en',word_timestamps=True,beam_size=1)[0] for w in seg.words],flush=True)
