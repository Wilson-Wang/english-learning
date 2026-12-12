#!/usr/bin/env python3
"""Extend an uncertain edge only when independent recognition improves."""
import argparse
import os
import pickle
import re
import subprocess
from difflib import SequenceMatcher
from pathlib import Path
import numpy as np
import torch
import whisper
from scipy.signal import fftconvolve
from auto_cut import words, read_pages, match_pages

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'JourneyToTheWest'


def decoded(path, start=0, duration=None):
    command = ['ffmpeg', '-v', 'error', '-ss', str(start), '-i', str(path)]
    if duration is not None:
        command += ['-t', str(duration)]
    command += ['-ac', '1', '-ar', '8000', '-f', 'f32le', 'pipe:1']
    return np.frombuffer(subprocess.check_output(command), dtype=np.float32)


def metrics(reference, text):
    heard = words(text)
    blocks = SequenceMatcher(None, reference, heard, autojunk=False).get_matching_blocks()
    aligned = [(a+i, b+i) for a,b,n in blocks for i in range(n)]
    if not aligned:
        return (0.0, len(reference), -1)
    return (len(aligned)/len(reference), aligned[0][0], aligned[-1][0])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--start', type=int, required=True)
    parser.add_argument('--end', type=int, required=True)
    parser.add_argument('--remaining', action='store_true')
    args = parser.parse_args()
    rows = []
    source_logs = ('remaining-a.log', 'remaining-b.log') if args.remaining else ('independent-a.log', 'independent-b.log')
    for path in (Path('/private/tmp') / ('journey-' + name) for name in source_logs):
        for line in path.read_text().splitlines():
            match = re.match(r'(\d{3}) (page-\d{3}) REVIEW [\d.]+ ([01]{2}) \| (.*)', line)
            if match and args.start <= int(match[1]) <= args.end:
                rows.append((int(match[1]), match[2], match[3], match[4]))
    torch.set_num_threads(4)
    model = whisper.load_model(str(Path.home()/'.cache/whisper/small.pt'), device='cpu')
    loaded_number = None
    temporary = Path('/private/tmp') / f'journey-repair-{os.getpid()}.mp3'
    for number, stem, edges, original_text in rows:
        if (number,stem) in {(2,'page-006'),(8,'page-012'),(15,'page-014'),(34,'page-011'),(36,'page-008'),(42,'page-010'),(44,'page-008'),(79,'page-006'),(108,'page-008')}:
            print(f'{number:03} {stem} repaired separately', flush=True)
            continue
        if edges == '11':
            print(f'{number:03} {stem} unresolved interior', flush=True)
            continue
        if number != loaded_number:
            pdf = next((DATA/'pdf').glob(f'{number:03}_*.pdf'))
            source = next((DATA/'mp3').glob(f'lv05-{number:03}_*.mp3'))
            folder = DATA/'page_audio'/pdf.stem
            pages = read_pages(pdf)
            cache = Path('/private/tmp/journey-word-cache')/f'{number:03}.pickle'
            matches = match_pages(pages, pickle.loads(cache.read_bytes()), 0.2)
            loaded_number = number
        page_number = int(stem[-3:])
        item = matches[page_number-1]
        clip = folder/f'{stem}.mp3'
        reference = words((folder/f'{stem}.txt').read_text(encoding='utf-8'))
        old = metrics(reference, original_text)
        probe_start = max(0., float(item['start'])-25)
        original_audio = decoded(source, probe_start, float(item['end']-item['start'])+50)
        segment = decoded(clip)
        if len(original_audio) < len(segment):
            print(f'{number:03} {stem} unresolved source window', flush=True)
            continue
        correlation = fftconvolve(original_audio, segment[::-1], mode='valid')
        offset = int(np.argmax(correlation))
        strength = float(correlation[offset] / np.dot(segment, segment))
        if strength < 0.85:
            print(f'{number:03} {stem} unresolved waveform={strength:.3f}', flush=True)
            continue
        start = probe_start + offset/8000
        end = start + len(segment)/8000
        new_start = max(0., start-0.6) if edges[0] == '0' else start
        new_end = end+0.6 if edges[1] == '0' else end
        subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(new_start),'-i',str(source),'-t',str(new_end-new_start),'-map','0:a:0','-af','asetnsamples=n=1152:p=1','-c:a','libmp3lame','-q:a','3',str(temporary)],check=True)
        result = model.transcribe(str(temporary), language='en', fp16=False, verbose=None)
        new = metrics(reference, result['text'])
        first_improved = edges[0]=='0' and new[1]==0 and old[1]>0
        last_improved = edges[1]=='0' and new[2]==len(reference)-1 and old[2]<len(reference)-1
        if (first_improved or last_improved) and new[0] >= old[0]-0.02 and new[1] <= old[1] and new[2] >= old[2]:
            clip.write_bytes(temporary.read_bytes())
            print(f'{number:03} {stem} UPDATED {old[0]:.3f}->{new[0]:.3f} edges={int(new[1]==0)}{int(new[2]==len(reference)-1)} | {result["text"].strip()}', flush=True)
        else:
            print(f'{number:03} {stem} unresolved {old[0]:.3f}->{new[0]:.3f} edges={int(new[1]==0)}{int(new[2]==len(reference)-1)}', flush=True)
    temporary.unlink(missing_ok=True)


if __name__ == '__main__':
    main()
