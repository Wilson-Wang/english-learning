"""Generate the Web app's offline part-of-speech index from ECDICT."""
import csv
import json
from collections import defaultdict
import re
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = root / 'littlefox-v3'
groups = {
    '代词': 'i he she it we you they me him her us them'.split(),
    '动词 · 助动词': 'be is am are was were been being have has had do did does'.split(),
    '助动词': 'could should would must might'.split()
}
common = {word for words in groups.values() for word in words}
tags = {'n':'名词','a':'形容词','adj':'形容词','adv':'副词','v':'动词',
        'vt':'动词','vi':'动词','prep':'介词','pron':'代词','conj':'连词',
        'art':'冠词','num':'数词','interj':'感叹词','int':'感叹词','aux':'助动词'}
forms = defaultdict(dict)
with (data / 'dict.csv').open(encoding='utf-8-sig') as f:
    for row in csv.DictReader(f):
        word = row['word']
        if word in common or not re.fullmatch("[a-z]+(?:'[a-z]+)?",word):
            continue
        if not row['tag'] and not any(0 < int(row[k] or 0) <= 20000 for k in ('bnc','frq')):
            continue
        parts = dict.fromkeys(tags[t] for t in re.findall(r'(?:^|\\n)([a-z]+)\.',row['translation']) if t in tags)
        if re.search(r'(?:^|/)0:[a-z]+/1:[ipd3]',row['exchange']):
            parts['动词'] = None
        for key,form in re.findall(r'(?:^|/)([spdi3rt]):([a-z]+)(?=/|$)',row['exchange']):
            part = '名词' if key=='s' else '形容词' if key in 'rt' else '动词'
            if part in parts:
                forms[form][part] = None
        if parts:
            groups.setdefault(' · '.join(parts),[]).append(word)
indexed = {word for words in groups.values() for word in words}
for word,parts in forms.items():
    if word not in indexed:
        groups.setdefault(' · '.join(parts),[]).append(word)
license_text = (data / 'LICENSE').read_text()
with (root.parent/'EnglishShelfWeb'/'word-pos.js').open('w') as f:
    f.write('/* ECDICT part-of-speech data\n'+license_text+'*/\nconst wordPos = new Map();\n')
    for tag,words in sorted(groups.items()):
        f.write('for (const word of "'+' '.join(words)+'".split(" ")) wordPos.set(word, '+json.dumps(tag,ensure_ascii=False)+');\n')
