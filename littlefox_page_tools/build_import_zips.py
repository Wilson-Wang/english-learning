from fox_paths import ROOT
import json
import re
import zipfile
from pathlib import Path


ROOT = (Path.home() / 'VSCodeProjects' / 'LittleFox')
OUTPUT = ROOT / 'zip_output'
SERIES = {
    'MagicMarker': ('magic-marker', 'Magic Marker'),
    'Cinderella': ('cinderella', 'Cinderella'),
    'BatAndFriends': ('bat-and-friends', 'Bat and Friends'),
}


def pdf_page_count(path):
    import subprocess

    result = subprocess.run(['pdfinfo', str(path)], check=True, capture_output=True, text=True)
    match = re.search(r'^Pages:\s+(\d+)$', result.stdout, re.MULTILINE)
    if not match:
        raise ValueError(f'Could not read PDF page count: {path}')
    return int(match.group(1))


def build(series):
    series_id, title = SERIES[series]
    root = ROOT / series
    pdfs = {p.stem: p for p in (root / 'pdf').glob('*.pdf')}
    folders = {p.name: p for p in (root / 'page_audio').iterdir() if p.is_dir()}
    if pdfs.keys() != folders.keys():
        raise ValueError(f'PDF/page_audio episode mismatch for {series}')

    episodes = []
    assets = []
    for stem, pdf in sorted(pdfs.items()):
        episode_id = stem[:3]
        if not episode_id.isdigit():
            raise ValueError(f'Unexpected episode filename: {stem}')
        episode_title = stem.split('_', 2)[-1]
        prefix = f'episodes/{episode_id}'
        pdf_rel = f'{prefix}/book.pdf'
        assets.append((pdf, pdf_rel))
        folder = folders[stem]
        audio = {}
        for mp3 in sorted(folder.glob('page-*.mp3')):
            match = re.fullmatch(r'page-(\d{3})\.mp3', mp3.name)
            if not match:
                raise ValueError(f'Unexpected audio filename: {mp3}')
            page_num = int(match.group(1))
            audio[str(page_num)] = f'{prefix}/pageAudio/{mp3.name}'
            txt = mp3.with_suffix('.txt')
            if not txt.is_file():
                raise FileNotFoundError(f'Missing text sidecar: {txt}')
            assets.append((mp3, audio[str(page_num)]))
        if not audio:
            raise ValueError(f'No page audio for {stem}')
        count = pdf_page_count(pdf)
        if any(not 1 <= int(page) <= count for page in audio):
            raise ValueError(f'Audio page outside PDF page range for {stem} ({count} pages)')
        episodes.append({
            'id': episode_id,
            'title': episode_title,
            'pdf': pdf_rel,
            'pageAudio': audio,
        })

    manifest = {
        'formatVersion': 1,
        'seriesId': series_id,
        'title': title,
        'episodes': episodes,
    }
    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / f'{series}.zip'
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_STORED) as archive:
        archive.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
        for source, relative in assets:
            archive.write(source, relative)
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise ValueError(f'ZIP CRC failure: {target}')
        names = set(archive.namelist())
        for episode in episodes:
            if episode['pdf'] not in names or any(path not in names for path in episode['pageAudio'].values()):
                raise ValueError(f'Broken manifest references: {episode["id"]}')
        loaded = json.loads(archive.read('manifest.json'))
        if len(loaded['episodes']) != len(pdfs):
            raise ValueError(f'Episode count mismatch in {target}')
    print(f'{target}: {len(episodes)} episodes, {len(assets) - len(episodes)} page MP3, {target.stat().st_size} bytes')


if __name__ == '__main__':
    for name in SERIES:
        build(name)
