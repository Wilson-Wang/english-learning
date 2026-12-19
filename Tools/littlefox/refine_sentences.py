"""Rebuild LittleFox v2 archives with speech-aware sentence boundaries.

Run python3 -m Tools.littlefox.refine_sentences from the project root.
"""
import argparse
import json
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZipFile

from ..audio.speech_windows import features, windows
from .reviewed_dialogue import BAT_CUTS, DIALOGUE, NEIGHBORS

ROOT = Path.home() / 'VSCodeProjects/LittleFox'
WORK = ROOT / '_processing/littlefox_page_tools/v2.1'
SERIES = ['BatAndFriends', 'Cinderella', 'Journey-to-the-West', 'MagicMarker']

# Page-local anchors for title music, sound effects and long scene changes.
ANCHORS = {
    'BatAndFriends': {
        (1,5): [(9.95,11.92),(12.28,13.87)],
        (4,9): [(5.92,9.53),(10.75,14.12)],
        (7,3): [(14.36,16.34),(33.34,36.26)],
        (11,7): [(4.15,7.56),(10.26,13.43)],
        (12,3): [(2.05,3.85),(16.03,18.34)],
        (12,8): [(8.8,11.65),(12.12,14.48)],
        (15,3): [(17.07,19.37),(34.4,36.67)],
        (18,3): [(0,2.33),(6.57,8.51)],
        (30,12): [(8.28,10.69),(11.08,12.53),(12.79,14.46)],
        (36,10): [(1.45,4.88)],
        (37,2): [(38.29,40.69),(41.34,43.5)],
        (47,6): [(2.3,3.82),(6.75,8.36),(12.19,13.85)],
        (55,5): [(3.25,6.83),(12.22,16.69),(18.25,21.86)],
        (58,6): [(8.62,10.95),(26.68,27.78),(27.78,29.48)],
        (59,12): [(2.58,4.51),(12.38,14.03)],
        (69,3): [(30.7,33.48),(34.04,37.12)],
    },
    'Cinderella': {(8,5): [(7.43,10.08),(11.94,14.02),(14.17,15.48)]},
    'MagicMarker': {
        (8,6): [(.19,2.55)],
        (15,4): [(4.52,6.45),(6.8,7.65),(7.7,9.15)],
        (23,3): [(0,3.37),(3.45,6.26)],
        (23,10): [(8.21,9.93),(10.02,12.88)],
        (36,11): [(0,2.35)],
        (41,5): [(.84,2.35)],
    }
}


def recut(name, key, rows, target):
    episode, page = key
    if name == 'BatAndFriends':
        start, stop, times = BAT_CUTS[key]
        original = 0 if times else 28.103
        for row,(a,b) in zip(rows,times):
            row.update(start=a,end=b)
    elif key in DIALOGUE:
        order, bounds = DIALOGUE[key]
        start, stop = bounds[0]-.03, bounds[-1]+.02
        texts = [r['text'] for r in rows]
        if key == (68,6):
            texts[0], texts[5] = 'I have an idea.', '… so I said, “You take that back!'
        if key == (57,9):
            texts[0] = texts[0].removesuffix(' 2,000?')
            texts.append('2,000?')
        if key == (34,9):
            texts = ['Oh!', '555-3047.']
        rows = [dict(text=texts[int(i)], start=a, end=b)
                for i,a,b in zip(order,bounds[::2],bounds[1::2])]
        original = 0
    else:
        original, start, stop = NEIGHBORS[key]
    source = next((ROOT/name/'mp3').glob(f'{episode:03}_*.mp3'))
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(source),'-ss',str(start),'-t',str(stop-start),
                    '-map','0:a:0','-af','asetnsamples=n=1152:p=1','-q:a','2',str(target)],check=True)
    audio = target.read_bytes()
    signal = features(audio)
    for r in rows:
        r['start'] = max(0,r['start']+original-start)
        r['end'] = min(signal[0]/16000,r['end']+original-start)
    return rows, signal, audio


def refine(name, args):
    source = ROOT/'import_packages'/f'{name}-v2.zip'
    out = args.output/f'{name}-v2.1.zip'
    replacements = {}
    review = []
    with ZipFile(source) as archive, tempfile.TemporaryDirectory(dir=args.work) as tmp:
        manifest = json.loads(archive.read('manifest.json'))
        for ep in manifest['episodes']:
            cache = args.features/f"{source.stem}-{ep['id']}.json"
            signals = json.loads(cache.read_text()) if cache.exists() else {}
            for page, path in ep['pageAudio'].items():
                key = int(ep['id']), int(page)
                rows = ep['pageSentences'][page]
                reviewed = name == 'MagicMarker' and key in DIALOGUE
                if (reviewed or (name == 'MagicMarker' and key in NEIGHBORS)
                        or (name == 'BatAndFriends' and key in BAT_CUTS)):
                    rows, signal, replacements[path] = recut(name,key,rows,Path(tmp)/'clip.mp3')
                else:
                    signal = signals[page] if signals else features(archive.read(path))
                if name == "BatAndFriends" and key == (55,5):
                    rows[1], rows[2] = rows[2], rows[1]
                if name == 'MagicMarker':
                    if key == (23,3):
                        rows.reverse()
                    if key == (54,15):
                        rows[-1]['start'] = 18.72
                    for row in rows:
                        row['text'] = row['text'].replace('thinkit’s','think it’s').replace('theysense','they sense')
                if name == 'Journey-to-the-West':
                    if key == (47,3):
                        rows[0]['start'] = 8.86
                    if key == (45,11):
                        rows[0]['end'] = 1.01
                    if key == (33,5):
                        rows[:1] = [dict(text='food.”',start=0,end=.78),
                                    dict(text='The pig lay down behind some bushes.',start=10.04,end=12.95)]
                if key in ANCHORS.get(name,{}):
                    times = ANCHORS[name][key]
                    assert len(times) == len(rows), (name,key,rows)
                    for row,(a,b) in zip(rows,times):
                        row.update(start=a,end=min(b,signal[0]/16000))
                joined = []
                for row in rows:
                    if joined and re.search(r'\b(?:Mr|Mrs|Dr)\.$',joined[-1]['text']):
                        joined[-1]['text'] += ' '+row['text']
                        joined[-1]['end'] = row['end']
                    else:
                        joined.append(row)
                final, issues = windows(joined,signal,oxford=reviewed)
                if name == 'MagicMarker' and key == (66,4):
                    for row,(a,b) in zip(final,[(1.19,2.16),(2.16,2.66),(2.66,3.94)]):
                        row.update(start=a,end=b)
                    issues = []
                if name == 'MagicMarker' and key == (62,6):
                    final[0]['end'] = final[1]['start'] = .94
                if name == 'MagicMarker' and key == (64,4):
                    final[4]['end'] = final[5]['start'] = 13.79
                if name == 'Journey-to-the-West' and key == (83,10):
                    cuts = [17.7,18.84,19.86,20.62,24.99]
                    for i,t in enumerate(cuts,5):
                        final[i-1]['end'] = t
                        final[i]['start'] = t
                if name == 'Journey-to-the-West' and key == (93,9):
                    final[8]['end'] = final[9]['start'] = 28.18
                    final[9]['end'] = final[10]['start'] = 29.18
                end = 0
                for row in final:
                    if not (end <= row['start'] < row['end'] <= signal[0]/16000):
                        raise ValueError((name,key,final,signal[0]))
                    end = row['end']
                for i in issues:
                    review.append(f"- 第 {key[0]} 集，第 {page} 页，第 {i+1} 句，{final[i]['text']}")
                ep['pageSentences'][page] = final
        replacements['manifest.json'] = json.dumps(manifest,ensure_ascii=False,separators=(',',':')).encode()
        with ZipFile(out.with_suffix('.part'),'w',allowZip64=False) as dest:
            for path in archive.namelist():
                if path in replacements:
                    dest.writestr(path,replacements[path])
                else:
                    with archive.open(path) as src, dest.open(path,'w') as dst:
                        shutil.copyfileobj(src,dst,1024*1024)
    out.with_suffix('.part').replace(out)
    (args.work/f'{name}.md').write_text(f'# {name} 句间无明显停顿的复听位置\n\n'+'\n'.join(review))
    print(out.name,len(replacements)-1,len(review),flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('series',nargs='*',default=SERIES)
    parser.add_argument('--output',type=Path,default=ROOT/'import_packages')
    parser.add_argument('--work',type=Path,default=WORK)
    parser.add_argument('--features',type=Path,default=WORK/'features')
    args = parser.parse_args()
    args.work.mkdir(parents=True,exist_ok=True)
    args.output.mkdir(parents=True,exist_ok=True)
    for name in args.series:
        refine(name,args)
