from oxford_paths import ocr_binary
import json, pickle, re, subprocess, sys
from pathlib import Path
from align import ROOT, HERE, prepare, match_pages

for stage in map(int, sys.argv[1:]):
    folder = ROOT / f'Stage {stage}'
    dest = HERE / 'cache' / 'regions' / str(stage)
    dest.mkdir(parents=True, exist_ok=True)
    for pdf in sorted(folder.glob('*.pdf')):
        n = int(re.match(r'\d+-(\d+)', pdf.name)[1])
        target = dest / f'{n:02}.pickle'
        if target.exists(): continue
        pages, transcript = prepare(stage, n)
        if stage == 6 and len(pages) < 15:
            target.write_bytes(pickle.dumps({})); continue
        matches = match_pages(pages, transcript, .2)
        selected = [p['page'] for p,m in zip(pages,matches)
                    if 3 <= p['page'] <= len(pages)-2 and
                    (not p['tokens'] or m['status'] != 'matched' or
                     not m.get('start_matched') or not m.get('end_matched'))]
        if selected:
            data = json.loads(subprocess.check_output([str(ocr_binary('ocr_regions')), str(pdf), *map(str,selected)]))
        else: data = {}
        target.write_bytes(pickle.dumps(data))
        print(stage, f'{n:02}', len(selected), flush=True)
    print('STAGE', stage, 'REGIONS DONE', flush=True)
