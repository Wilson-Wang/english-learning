from pathlib import Path
import sys

ROOT = Path.home() / 'VSCodeProjects' / 'LittleFox'
WORK = ROOT / '_processing' / 'littlefox_page_tools'
STAGING = WORK / 'staging'
STAGING.mkdir(parents=True, exist_ok=True)

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'page_audio_tools'))
