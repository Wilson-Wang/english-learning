import json
import re
import subprocess
import zipfile
from pathlib import Path


ROOT = (Path.home() / 'VSCodeProjects' / '牛津树')
OUTPUT = ROOT / 'zip_output'


def build(stage):
    root = ROOT / f'Stage {stage}'
    pdfs = {p.stem: p for p in root.rglob('*.pdf')}
    folders = sorted(p for p in (root / 'page_audio').iterdir() if p.is_dir())
    episodes = []
    assets = []
    for folder in folders:
        pdf = pdfs[folder.name]
        match = re.fullmatch(r'(\d+-\d+)\s+(.+)', folder.name)
        episode_id, title = match.groups()
        prefix = f'episodes/{episode_id}'
        pdf_path = f'{prefix}/book.pdf'
        info = subprocess.check_output(['pdfinfo', str(pdf)], text=True)
        page_count = int(re.search(r'^Pages:\s+(\d+)$', info, re.MULTILINE).group(1))
        assets.append((pdf, pdf_path))
        audio = {}
        for mp3 in sorted(folder.glob('page-*.mp3')):
            page = int(re.fullmatch(r'page-(\d{3})\.mp3', mp3.name).group(1))
            if not 1 <= page <= page_count:
                raise ValueError(f'PDF 页码越界 {mp3}')
            txt = mp3.with_suffix('.txt')
            if not txt.is_file():
                raise FileNotFoundError(txt)
            audio[str(page)] = f'{prefix}/pageAudio/{mp3.name}'
            assets.append((mp3, audio[str(page)]))
            assets.append((txt, f'{prefix}/pageAudio/{txt.name}'))
        if not audio:
            raise ValueError(f'没有逐页音频 {folder}')
        episodes.append({'id': episode_id, 'title': title, 'pdf': pdf_path, 'pageAudio': audio})

    manifest = {'formatVersion': 1, 'seriesId': f'oxford-tree-stage-{stage}',
                'title': f'牛津树 Stage {stage}', 'episodes': episodes}
    OUTPUT.mkdir(parents=True, exist_ok=True)
    target = OUTPUT / f'牛津树Stage{stage}.zip'
    with zipfile.ZipFile(target, 'w', compression=zipfile.ZIP_STORED) as archive:
        archive.writestr('manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2))
        for source, relative in assets:
            archive.write(source, relative)
    with zipfile.ZipFile(target) as archive:
        if archive.testzip() is not None:
            raise ValueError(f'ZIP 校验失败 {target}')
        names = set(archive.namelist())
        loaded = json.loads(archive.read('manifest.json'))
        for ep in loaded['episodes']:
            if ep['pdf'] not in names or any(path not in names or path[:-4] + '.txt' not in names
                                             for path in ep['pageAudio'].values()):
                raise ValueError(f'资源缺失 {ep["id"]}')
    print(f'{target.name} {len(episodes)} 本 {sum(len(e["pageAudio"]) for e in episodes)} 页 {target.stat().st_size} 字节', flush=True)


if __name__ == '__main__':
    for stage in range(1, 10):
        build(stage)
