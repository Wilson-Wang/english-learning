#!/usr/bin/env python3
import argparse
import pickle
import shutil
import subprocess
from pathlib import Path
from faster_whisper import WhisperModel
from auto_cut import read_pages, transcribe, match_pages
from reviewed_boundaries import apply_reviewed_boundaries

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'JourneyToTheWest'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--start', type=int, default=1)
    parser.add_argument('--end', type=int, default=108)
    args = parser.parse_args()
    pdfs = {int(p.name[:3]): p for p in (DATA / 'pdf').glob('*.pdf')}
    mp3s = {int(p.name[5:8]): p for p in (DATA / 'mp3').glob('*.mp3')}
    if set(pdfs) != set(mp3s) or set(pdfs) != set(range(1, 109)):
        raise ValueError('PDF and MP3 numbers must both cover 001–108 exactly')
    model = WhisperModel(str(Path.home() / '.cache/whisper/faster-whisper-base'), device='cpu', compute_type='int8')
    for number in range(args.start, args.end + 1):
        out = DATA / 'page_audio' / pdfs[number].stem
        out.mkdir(parents=True, exist_ok=True)
        for stale in out.glob("page-*"):
            if stale.suffix in {".mp3", ".txt"}:
                stale.unlink()
        print(f'{number:03d}: processing', flush=True)
        pages = read_pages(pdfs[number])
        cache = Path("/private/tmp/journey-word-cache") / f"{number:03}.pickle"
        if cache.exists():
            transcript = pickle.loads(cache.read_bytes())
        else:
            transcript = transcribe(model, mp3s[number])
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_bytes(pickle.dumps(transcript))
        matches = match_pages(pages, transcript, 0.2)
        apply_reviewed_boundaries(number, matches)
        active = [m for m in matches if m['status'] in {'matched', 'review'}]
        for page, item in zip(pages, matches):
            name = f'page-{page["page"]:03}'
            if item['status'] in {'cover', 'no_text'}:
                continue
            (out / f'{name}.txt').write_text(page['text'] + '\n', encoding='utf-8')
            if item['status'] == 'duplicate':
                src = out / f'page-{item["duplicate_of"]:03}.mp3'
                if src.exists():
                    shutil.copyfile(src, out / f'{name}.mp3')
                else:
                    print(f'{number:03d} {name}: unmatched duplicate', flush=True)
                continue
            if item['status'] == 'unmatched':
                print(f'{number:03d} {name}: unmatched', flush=True)
                continue
            clip = out / f'{name}.mp3'
            subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-ss', str(item['start']), '-i', str(mp3s[number]), '-t', str(item['end'] - item['start']), '-map', '0:a:0', '-af', 'asetnsamples=n=1152:p=1', '-c:a', 'libmp3lame', '-q:a', '3', str(clip)], check=True)
            if item['coverage'] < 0.85 or not all((item['start_matched'], item['end_matched'])):
                print(f'{number:03d} {name}: REVIEW source={item["coverage"]:.2f} edges={int(item["start_matched"])}{int(item["end_matched"])}', flush=True)
        print(f'{number:03d}: done ({len(active)} clips)', flush=True)


if __name__ == '__main__':
    main()
