import json,zipfile,hashlib
from pathlib import Path as P
for p in P('Tools/littlefox-v3').glob('*-v3.zip'):
 with zipfile.ZipFile(p) as z:
  assert z.testzip() is None
  m=json.loads(z.read('manifest.json'))
  assert m['formatVersion']==3
  rows=[r for e in m['episodes'] for a in e['pageSentences'].values() for r in a]
  assert all(w['text'].lower() in m['dictionary'] for r in rows for w in r.get('words',[]))
  h=hashlib.sha256()
  with p.open('rb') as f:
   for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
  print(p.name,p.stat().st_size,len(rows),sum(bool(r.get('regions')) for r in rows),sum(len(r.get('words',[])) for r in rows),h.hexdigest(),flush=True)
