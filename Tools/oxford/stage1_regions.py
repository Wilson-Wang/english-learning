from oxford_paths import ocr_binary
import json, pickle, re, subprocess
from align import ROOT, HERE

dest = HERE/'cache'/'regions'/'1'
dest.mkdir(parents=True, exist_ok=True)
for pdf in sorted((ROOT/'Stage 1').glob('*.pdf')):
    n = int(re.match(r'\d+-(\d+)', pdf.name)[1])
    if n < 12: continue
    target = dest/f'{n:02}.pickle'
    if target.exists(): continue
    count = len(pickle.loads((HERE/'cache'/'ocr_fixed'/'1'/f'{n:02}.pickle').read_bytes()))
    if n == 21: indexes = [*range(4,11), *range(13,20)]
    elif count == 9: indexes = range(2,10)
    elif count == 10: indexes = range(3,11)
    elif count == 12: indexes = range(3,11)
    elif count == 11: indexes = range(2,10)
    elif count == 13: indexes = range(4,12)
    elif count in (15,16): indexes = range(3,count-1)
    else: raise ValueError((n,count))
    data = json.loads(subprocess.check_output([str(ocr_binary('ocr_regions')),str(pdf),*map(str,indexes)]))
    target.write_bytes(pickle.dumps(data))
    print(n, count, flush=True)
print('STAGE 1 REGIONS DONE',flush=True)
