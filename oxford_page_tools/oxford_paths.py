from pathlib import Path
import subprocess

ROOT = Path.home() / 'VSCodeProjects' / '牛津树'
WORK = ROOT / '_processing' / 'oxford_page_tools'
WORK.mkdir(parents=True, exist_ok=True)


def ocr_binary(name):
    source = Path(__file__).resolve().parent / (name + '.swift')
    binary = WORK / name
    if not binary.exists() or binary.stat().st_mtime < source.stat().st_mtime:
        subprocess.run(['swiftc', str(source), '-o', str(binary)], check=True)
    return binary
