from oxford_paths import WORK, ocr_binary
import os
import pickle
import subprocess
from pathlib import Path
from pypdf import PdfReader

root=(Path.home() / 'VSCodeProjects' / '牛津树')
here=WORK
for stage in range(1,10):
    dest=here/'cache'/'ocr'/str(stage)
    dest.mkdir(parents=True,exist_ok=True)
    for pdf in sorted((root/f'Stage {stage}').glob('*.pdf')):
        number=int(pdf.name.split('-')[1].split()[0])
        target=dest/f'{number:02}.pickle'
        if target.exists():continue
        pages=len(PdfReader(pdf).pages)
        env=os.environ.copy()
        if stage>1 and not (stage==6 and pages<15):env['OX_CROP']='1'
        else:env.pop('OX_CROP',None)
        data=subprocess.check_output([str(ocr_binary('ocr')),str(pdf)],env=env)
        import json
        target.write_bytes(pickle.dumps(json.loads(data)))
        print(f'{stage} {number:02} {pages} pages',flush=True)
    print(f'STAGE {stage} DONE',flush=True)
