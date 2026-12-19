from pathlib import Path

ROOT = Path.home() / 'VSCodeProjects' / 'LittleFox'
SOURCE = ROOT / 'JourneyToTheWest'
WORK = ROOT / '_processing' / 'journey-west-build'
WORK.mkdir(parents=True, exist_ok=True)
