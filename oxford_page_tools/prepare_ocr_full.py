from oxford_paths import WORK, ocr_binary
import json,os,pickle,subprocess
from pathlib import Path
here=WORK
root=(Path.home() / 'VSCodeProjects' / '牛津树')
env=os.environ.copy();env.pop('OX_CROP',None);env.pop('OX_FAST',None)
for stage in range(1,10):
 dest=here/'cache'/'ocr_fixed'/str(stage);dest.mkdir(parents=True,exist_ok=True)
 for pdf in sorted((root/f'Stage {stage}').glob('*.pdf')):
  n=int(pdf.name.split('-')[1].split()[0]);out=dest/f'{n:02}.pickle'
  if out.exists():continue
  data=json.loads(subprocess.check_output([str(ocr_binary('ocr')),str(pdf)],env=env))
  out.write_bytes(pickle.dumps(data));print(f'{stage} {n:02}',flush=True)
 print(f'STAGE {stage} DONE',flush=True)
