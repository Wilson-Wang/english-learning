#!/usr/bin/env python3
"""Use short windows to recover page boundaries missed by whole-book recognition."""
import argparse
import pickle
import subprocess
from difflib import SequenceMatcher
from pathlib import Path
from faster_whisper import WhisperModel
from auto_cut import read_pages, match_pages, words, transcribe

DATA = Path(__file__).resolve().parent.parent / 'JourneyToTheWest'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--start', type=int, required=True)
    parser.add_argument('--end', type=int, required=True)
    args = parser.parse_args()
    model = WhisperModel(str(Path.home() / '.cache/whisper/faster-whisper-base'), device='cpu', compute_type='int8')
    for number in range(args.start, args.end + 1):
        pdf = next((DATA / 'pdf').glob(f'{number:03}_*.pdf'))
        audio = next((DATA / 'mp3').glob(f'lv05-{number:03}_*.mp3'))
        pages = read_pages(pdf)
        original = pickle.loads((Path('/private/tmp/journey-word-cache') / f'{number:03}.pickle').read_bytes())
        matches = match_pages(pages, original, 0.2)
        print(f'{number:03}: checking boundaries', flush=True)
        for page, item in zip(pages, matches):
            if item['status'] not in {'matched', 'review'}:
                continue
            start, end = item['start'], item['end']
            improved = False
            for edge in ('start', 'end'):
                if item[f'{edge}_matched']:
                    continue
                window_start = max(0.0, (start - 20 if edge == 'start' else end - 6))
                window_end = start + 6 if edge == 'start' else end + 20
                segments, _ = model.transcribe(str(audio), language='en', word_timestamps=True, vad_filter=False, clip_timestamps=f'{window_start},{window_end}')
                heard = []
                for segment in segments:
                    for word in segment.words or []:
                        tokens = words(word.word)
                        if tokens:
                            heard.append({'text': tokens[0], 'start': word.start, 'end': word.end})
                blocks = SequenceMatcher(None, page['tokens'], [w['text'] for w in heard], autojunk=False).get_matching_blocks()
                aligned = [(ref+n, aud+n) for ref, aud, count in blocks for n in range(count)]
                if len(aligned) < 3:
                    continue
                if edge == 'start' and aligned[0][0] < item['first_match_index']:
                    candidate = max(0., heard[aligned[0][1]]['start'] - 0.2)
                    if candidate < start:
                        start = candidate
                        improved = True
                if edge == 'end' and aligned[-1][0] > item['last_match_index']:
                    candidate = heard[aligned[-1][1]]['end'] + 0.2
                    if candidate > end:
                        end = candidate
                        improved = True
            if improved:
                clip = DATA / 'page_audio' / pdf.stem / f'page-{page["page"]:03}.mp3'
                subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(start),'-i',str(audio),'-t',str(end-start),'-map','0:a:0','-af','asetnsamples=n=1152:p=1','-c:a','libmp3lame','-q:a','3',str(clip)],check=True)
                clip_words = [w['text'] for w in transcribe(model, clip, False)]
                blocks = SequenceMatcher(None, page['tokens'], clip_words, autojunk=False).get_matching_blocks()
                coverage = sum(n for _, _, n in blocks) / len(page['tokens'])
                print(f'{number:03} page-{page["page"]:03}: updated clip={coverage:.2f}', flush=True)
        print(f'{number:03}: checked', flush=True)


if __name__ == '__main__':
    main()
