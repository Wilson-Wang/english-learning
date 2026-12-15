#!/usr/bin/env python3
from journey_paths import WORK
import argparse
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('--start',type=int,required=True)
p.add_argument('--end',type=int,required=True)
p.add_argument('--remaining',action='store_true')
a=p.parse_args()
items=[]
logs = ((WORK / 'journey-repair-remaining.log'),) if a.remaining else ((WORK / 'journey-repair-a.log'),(WORK / 'journey-repair-b.log'))
for log in logs:
    for line in log.read_text().splitlines():
        m=re.match(r'(\d{3}) page-(\d{3}) unresolved(?! interior)',line)
        if m and a.start<=int(m[1])<=a.end and (int(m[1]),int(m[2])) not in {(41,2),(54,2),(73,3),(93,10),(103,7)}:
            items.append((int(m[1]),int(m[2])))


def check(item):
    result=subprocess.run(['python3',str(Path(__file__).with_name('context_review.py')),str(item[0]),str(item[1])],capture_output=True,text=True)
    output='; '.join(result.stdout.splitlines())
    print(f'{item[0]:03} page-{item[1]:03} exit={result.returncode} {output}',flush=True)
    if result.returncode:
        print(result.stderr,flush=True)

with ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(check,items))
