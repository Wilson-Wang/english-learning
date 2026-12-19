"""Build a self-contained v3 ZIP from a timed textbook on macOS."""
import argparse
import json
import re
import subprocess
import tempfile
import zipfile
from pathlib import Path

TOKEN = re.compile(r"[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*")


def normalize(text):
    return text.lower().replace('’', "'")


def locate(rows, words):
    values = [normalize(w['text']) for w in words]
    # A printed page number can precede repeated exclamations. Anchor the
    # complete transcript first when it occurs exactly once.
    transcript = [normalize(word) for row in rows for word in TOKEN.findall(row['text'])]
    starts = [i for i in range(len(values)) if values[i:i+len(transcript)] == transcript]
    cursor = starts[0] if len(starts) == 1 else 0
    for row in rows:
        tokens = TOKEN.findall(row['text'])
        wanted = list(map(normalize, tokens))
        size = len(tokens)
        if not size:
            continue
        candidates = [i for i in range(cursor, len(words)-size+1) if values[i:i+size] == wanted]
        if not candidates:
            continue
        if len(candidates)>1 and candidates[0] != cursor:
            continue
        start = candidates[0]
        cursor = start+size
        boxes = [[round(max(0,v),6) for v in w['rect']] for w in words[start:cursor]]
        if any(min(box[2:])<=0 for box in boxes):
            continue
        row['words'] = [dict(text=t,rect=r) for t,r in zip(tokens, boxes)]
        row['regions'] = []
        for x,y,w,h in boxes:
            if row['regions']:
                last = row['regions'][-1]
                a,b,c,d = last
                if abs(b+d/2-y-h/2)<max(h,d)*.5 and a<=x<=a+c+.05:
                    last[1:] = [min(y,b),max(x+w,a+c)-a,max(y+h,b+d)-min(y,b)]
                    continue
            row['regions'].append([x,y,w,h])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--dictionary',type=Path)
    parser.add_argument('--ocr',action='store_true')
    args = parser.parse_args()
    if args.output.exists():
        parser.error('请指定新的完整教材文件名')
    missing=[]
    total=0
    with tempfile.TemporaryDirectory(dir=args.output.parent) as temp:
        folder=Path(temp)
        tool=folder/'locate'
        subprocess.run(['swiftc','-module-cache-path',str(folder/'modules'),str(Path(__file__).with_name('locate.swift')),'-o',str(tool)],check=True)
        with zipfile.ZipFile(args.source) as src, zipfile.ZipFile(folder/'book.zip','w',allowZip64=False) as dst:
            manifest=json.loads(src.read('manifest.json'))
            if manifest['formatVersion']!=2:
                parser.error('需要包含逐页音频和时间轴的 v2 完整包')
            manifest['formatVersion']=3
            manifest['dictionary']=json.loads(args.dictionary.read_text()) if args.dictionary else {}
            for ep in manifest['episodes']:
                pdf=folder/'episode.pdf'
                pdf.write_bytes(src.read(ep['pdf']))
                pages=json.loads(subprocess.check_output([str(tool),str(pdf)]+(['--ocr'] if args.ocr else [])))
                for num,rows in ep['pageSentences'].items():
                    locate(rows,pages[int(num)-1])
                    total+=len(rows)
                    missing.extend((ep['id'],num,i+1) for i,r in enumerate(rows) if not r.get('regions'))
            for entry in src.infolist():
                if entry.filename!='manifest.json' and not entry.is_dir():
                    dst.writestr(entry.filename,src.read(entry))
            dst.writestr('manifest.json',json.dumps(manifest,ensure_ascii=False,separators=(',',':')))
        (folder/'book.zip').rename(args.output)
    print(f'已定位 {total-len(missing)}/{total} 句。未定位的集、页、句序：', missing)


if __name__=='__main__':
    main()
