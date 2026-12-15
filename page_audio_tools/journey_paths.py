from pathlib import Path

DATA = Path.home() / 'VSCodeProjects' / 'LittleFox' / 'JourneyToTheWest'
WORK = DATA.parent / '_processing' / 'journey-page-tools'
WORK.mkdir(parents=True, exist_ok=True)
