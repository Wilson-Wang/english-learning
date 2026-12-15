from fox_paths import STAGING
import argparse
import pickle
import re
import subprocess
from pathlib import Path
from faster_whisper import WhisperModel
from auto_cut import read_pages, match_pages, transcribe, words

ROOT = (Path.home() / 'VSCodeProjects' / 'LittleFox')

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('series', choices=['MagicMarker', 'Cinderella', 'BatAndFriends'])
    parser.add_argument('--start',type=int,default=1)
    parser.add_argument('--end',type=int,default=999)
    args = parser.parse_args()
    folder = ROOT / args.series
    pdfs = {p.stem:p for p in (folder/'pdf').glob('*.pdf')}
    mp3s = {p.stem:p for p in (folder/'mp3').glob('*.mp3')}
    if pdfs.keys() != mp3s.keys():
        raise ValueError('PDF and MP3 names do not match')
    model=WhisperModel(str(Path.home()/'.cache/whisper/faster-whisper-base'),device='cpu',compute_type='int8',cpu_threads=4)
    for name,pdf in sorted(pdfs.items()):
        n=int(name[:3])
        if not args.start <= n <= args.end:continue
        out=STAGING/args.series/name
        out.mkdir(parents=True,exist_ok=True)
        if any(out.glob('page-*')):raise FileExistsError(f'Existing staged pages: {out}')
        pages=read_pages(pdf)
        for page in pages:
            page['text']=re.sub(r'\b([Yy])\s+(?=(?:es|ou|our|oo|esterday|e+ew|eah|ellow)\b)',r'\1',page['text'],flags=re.I)
            page['tokens']=words(page['text'])
            page['cover']=page['cover'] or 'copyright' in page['text'].lower()
        cache=STAGING/args.series/'cache'/f'{n:03}.pickle'
        cache.parent.mkdir(parents=True,exist_ok=True)
        if cache.exists(): transcript=pickle.loads(cache.read_bytes())
        else:
            transcript=transcribe(model,mp3s[name]); cache.write_bytes(pickle.dumps(transcript))
        matches=match_pages(pages,transcript,.2)
        for page,item in zip(pages,matches):
            if item['status'] in {'cover','no_text'}:continue
            if item['status'] not in {'matched','review'}:
                print(f'{args.series} {n:03} {page["page"]:03} {item["status"]}',flush=True);continue
            stem=f'page-{page["page"]:03}'
            (out/f'{stem}.txt').write_text(page['text']+'\n',encoding='utf-8')
            subprocess.run(['ffmpeg','-v','error','-n','-ss',str(item['start']),'-i',str(mp3s[name]),'-t',str(round(item['end']-item['start'],3)),'-map','0:a:0','-af','asetnsamples=n=1152:p=1','-c:a','libmp3lame','-q:a','3',str(out/f'{stem}.mp3')],check=True)
            print(f'{args.series} {n:03} {page["page"]:03} {item["coverage"]:.3f} {int(item["start_matched"])}{int(item["end_matched"])} {item["start"]:.3f} {item["end"]:.3f}',flush=True)
        print(f'{args.series} {n:03} DONE',flush=True)

if __name__=='__main__':main()
