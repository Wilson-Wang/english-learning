from oxford_paths import WORK
import pickle
from pathlib import Path
from faster_whisper import WhisperModel

root=(Path.home() / 'VSCodeProjects' / '牛津树' / 'Stage 1')
cache=WORK/'cache'/'stage1'
cache.mkdir(parents=True,exist_ok=True)
model=WhisperModel(str(Path.home()/'.cache/whisper/faster-whisper-base'),device='cpu',compute_type='int8',cpu_threads=4)
for audio in sorted(root.glob('*.mp3')):
    number=int(audio.name.split('-')[1].split()[0])
    out=cache/f'{number:02}.pickle'
    if out.exists():continue
    segments,_=model.transcribe(str(audio),language='en',word_timestamps=True)
    data=[{'start':s.start,'end':s.end,'text':s.text.strip(),'words':[{'start':w.start,'end':w.end,'text':w.word.strip()} for w in s.words]} for s in segments]
    out.write_bytes(pickle.dumps(data))
    print(f'{number:02} {audio.name} {len(data)} segments',flush=True)
