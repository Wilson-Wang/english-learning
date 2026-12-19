from fox_paths import STAGING, WORK
import argparse
import re
from difflib import SequenceMatcher
from pathlib import Path

import torch
import whisper

parser = argparse.ArgumentParser()
parser.add_argument('series', choices=['MagicMarker', 'Cinderella'])
args = parser.parse_args()
root = STAGING / args.series
log_series = {'MagicMarker': 'magic', 'Cinderella': 'cinderella'}[args.series]
review_log = WORK / f'fox-base-{log_series}.log'
base_edges = {}
for line in review_log.read_text().splitlines():
    match = re.match(args.series + r' (\d{3}) (\d{3}) [\d.]+ ([01]{2}) \|', line)
    if match:
        base_edges[(match[1], match[2])] = match[3]

changed_text = set()
if args.series == 'MagicMarker':
    for name in ('fox-reordered.log', 'fox-reordered-more.log'):
        for line in (WORK / name).read_text().splitlines():
            match = re.match(r'(\d{3}) page-(\d{3}) ', line)
            if match:
                changed_text.add(match.groups())
    changed_text.update({('008', '003'), ('021', '003'), ('025', '002')})
changed_text.update({
    ('018', '003'), ('020', '005'), ('020', '006'), ('039', '006'),
    ('042', '008'), ('049', '007'), ('049', '013'), ('050', '011'),
    ('051', '010'), ('056', '006'), ('059', '002'), ('059', '007'),
    ('070', '011'),
})

torch.set_num_threads(4)
model = whisper.load_model(str(Path.home() / '.cache/whisper/small.pt'), device='cpu')
tokenize = lambda text: re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)?", text.lower().replace('’', "'").replace('‘', "'"))
for folder in sorted(root.iterdir()):
    if not folder.is_dir() or not folder.name[:3].isdigit():
        continue
    episode = folder.name[:3]
    for audio in sorted(folder.glob('page-*.mp3')):
        page = audio.stem[-3:]
        key = (episode, page)
        if base_edges.get(key) == '11' and key not in changed_text:
            continue
        expected = tokenize(audio.with_suffix('.txt').read_text(encoding='utf-8'))
        heard = tokenize(model.transcribe(str(audio), language='en', fp16=False, verbose=None)['text'])
        blocks = SequenceMatcher(None, expected, heard, autojunk=False).get_matching_blocks()
        aligned = [(a + offset, b + offset) for a, b, size in blocks for offset in range(size)]
        start = bool(aligned and aligned[0][0] == 0)
        end = bool(aligned and aligned[-1][0] == len(expected) - 1)
        coverage = len(aligned) / len(expected) if expected else 1.0
        print(f'{args.series} {episode} {page} {coverage:.3f} {int(start)}{int(end)} | ' + ' '.join(heard), flush=True)
