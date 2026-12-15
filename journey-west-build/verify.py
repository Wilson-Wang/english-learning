from west_paths import SOURCE, WORK
import json, io, hashlib
from pathlib import Path
from zipfile import ZipFile
from PIL import Image
import av
root=WORK
src=(Path.home() / 'VSCodeProjects' / 'LittleFox' / 'JourneyToTheWest' / 'page_audio')
folders={p.name[:3]:p for p in src.iterdir() if p.is_dir()}
with ZipFile(SOURCE.parent/'import_packages'/'Journey-to-the-West-v2.zip') as z:
    assert z.testzip() is None
    m=json.loads(z.read('manifest.json'))
    names=set(z.namelist())
    assert len(names)==len(z.infolist())
    for p in [m['cover']]+[e['cover'] for e in m['episodes']]:
        with Image.open(io.BytesIO(z.read(p))) as im: im.verify()
    count=0; maxover=0; errors=[]
    for e in m['episodes']:
        assert set(e['pageAudio'])==set(e['pageSentences'])
        assert set(e['pageAudio'])<=set(e['pageOrientation'])
        for page,path in e['pageAudio'].items():
            data=z.read(path)
            local=folders[e['id']]/('page-%03d.mp3'%int(page))
            assert hashlib.sha256(data).digest()==hashlib.sha256(local.read_bytes()).digest(),path
            with av.open(io.BytesIO(data)) as f: dur=f.duration/av.time_base
            last=0
            for row in e['pageSentences'][page]:
                assert row['text'].strip() and row['start']>=last and row['end']>row['start'],(e['id'],page,row,last)
                last=row['end']
            if last>dur+.05: errors.append((e['id'],page,last,dur))
            maxover=max(maxover,last-dur)
            count+=1
    (root/'verify-manifest.json').write_text(json.dumps(m))
    (root/'verify-files.json').write_text(json.dumps(sorted(names)))
    print('episodes',len(m['episodes']),'audio pages',count,'duration errors',errors[:20],'max over',maxover)
    assert not errors
