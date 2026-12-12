#!/usr/bin/env python3
import pickle
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from auto_cut import read_pages, match_pages

DATA = Path(__file__).resolve().parent.parent / 'JourneyToTheWest'
errors = []
clips = []
for number in range(1, 109):
    pdf = next((DATA / 'pdf').glob(f'{number:03}_*.pdf'))
    out = DATA / 'page_audio' / pdf.stem
    if not out.is_dir():
        errors.append(f'{number:03}: missing episode directory')
        continue
    pages = read_pages(pdf)
    transcript = pickle.loads((Path('/private/tmp/journey-word-cache') / f'{number:03}.pickle').read_bytes())
    matches = match_pages(pages, transcript, 0.2)
    expected = set()
    previous_clip = None
    for page, item in zip(pages, matches):
        if item['status'] in {'no_text', 'cover'}:
            continue
        if item['status'] in {'matched', 'review'}:
            if previous_clip and previous_clip['end'] != item['start']:
                errors.append(f'{number:03}: page audio boundary mismatch between {previous_clip["page"]:03} and {page["page"]:03}')
            previous_clip = item
        stem = f'page-{page["page"]:03}'
        expected.add(stem)
        txt = out / f'{stem}.txt'
        mp3 = out / f'{stem}.mp3'
        if not txt.is_file() or txt.read_text(encoding='utf-8') != page['text'] + '\n':
            errors.append(f'{number:03} {stem}: missing or different text')
        if not mp3.is_file():
            errors.append(f'{number:03} {stem}: missing audio')
        else:
            clips.append(mp3)
    for path in out.iterdir():
        if not path.is_file() or path.suffix not in {'.mp3', '.txt'} or path.stem not in expected:
            errors.append(f'{number:03}: unexpected {path.name}')


def probe(path):
    result = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(path)], capture_output=True, text=True)
    if result.returncode != 0 or not result.stdout.strip() or float(result.stdout.strip()) <= 0:
        return str(path)

with ThreadPoolExecutor(max_workers=6) as pool:
    for bad in pool.map(probe, clips):
        if bad:
            errors.append(f'invalid audio: {bad}')
print(f'episodes=108 clips={len(clips)} errors={len(errors)}')
for error in errors:
    print(error)
raise SystemExit(bool(errors))
