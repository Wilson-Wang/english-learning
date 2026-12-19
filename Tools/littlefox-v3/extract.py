from pathlib import Path as P
import subprocess,concurrent.futures
def run(p):
 base=P('Tools/littlefox-v3')/(p.parents[1].name+p.name[:3])
 base.with_suffix('.pdfjson').write_bytes(subprocess.check_output(['Tools/littlefox-v3/text',str(p),str(base)+'.jpg']))
with concurrent.futures.ThreadPoolExecutor(3) as pool:list(pool.map(run,[p for p in P('../LittleFox').glob('*/pdf/*.pdf') if 'JourneyToTheWest' in str(p)]))
