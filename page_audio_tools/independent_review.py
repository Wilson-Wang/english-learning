#!/usr/bin/env python3
"""Independently transcribe flagged clips using the local Whisper small model."""
import argparse
import re
from difflib import SequenceMatcher
from pathlib import Path
import torch
import whisper
from auto_cut import words

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'JourneyToTheWest'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--start', type=int, required=True)
    parser.add_argument('--end', type=int, required=True)
    parser.add_argument('--remaining', action='store_true')
    parser.add_argument('--completed-edges', action='store_true')
    args = parser.parse_args()
    report = (ROOT / 'page_audio_tools/自动核对提示.txt').read_text(encoding='utf-8')
    flagged = [(int(e), int(p)) for e, p in re.findall(r'第 (\d+) 集 page-(\d+)', report)]
    if args.completed_edges:
        flagged = [(int(e), int(p)) for e,p in re.findall(r'^(\d{3}) page-(\d{3}):', Path('/private/tmp/journey-context-completed.log').read_text(), re.MULTILINE)]
    if args.remaining:
        flagged_set = set(flagged)
        flagged = [(int(d.name[:3]), int(p.stem[-3:])) for d in sorted((DATA / 'page_audio').iterdir()) if d.is_dir() for p in sorted(d.glob('page-*.mp3')) if (int(d.name[:3]), int(p.stem[-3:])) not in flagged_set]
    torch.set_num_threads(4)
    model = whisper.load_model(str(Path.home() / '.cache/whisper/small.pt'), device='cpu')
    for episode, page in flagged:
        if not args.start <= episode <= args.end:
            continue
        folder = next((DATA / 'page_audio').glob(f'{episode:03}_*'))
        stem = f'page-{page:03}'
        target = words((folder / f'{stem}.txt').read_text(encoding='utf-8'))
        result = model.transcribe(str(folder / f'{stem}.mp3'), language='en', fp16=False, verbose=None)
        heard = words(result['text'])
        blocks = SequenceMatcher(None, target, heard, autojunk=False).get_matching_blocks()
        aligned = [(a+i, b+i) for a,b,n in blocks for i in range(n)]
        coverage = len(aligned) / len(target)
        first = bool(aligned and aligned[0][0] == 0)
        last = bool(aligned and aligned[-1][0] == len(target)-1)
        status = 'PASS' if coverage >= 0.90 and first and last else 'REVIEW'
        print(f'{episode:03} {stem} {status} {coverage:.3f} {int(first)}{int(last)} | {result["text"].strip()}', flush=True)


if __name__ == '__main__':
    main()
