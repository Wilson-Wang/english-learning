from pages import *
import zipfile,hashlib,collections
for p in P().glob('*.zip'):
 with zipfile.ZipFile(p) as z:
  assert not z.testzip()
  m=json.loads(z.read('manifest.json'))
  assert len(set(z.namelist()))==len(z.namelist())
  print(p,collections.Counter(e['id'][1] for e in m['episodes']))
  for e in m['episodes']:
   k=e['id']
   assert z.read(e['pdf'])==P(books[k][0]).read_bytes()
   assert set(e['pageAudio'])==set(e['pageSentences'])
   assert all(str(n) in e['pageAudio']for n in range(4,11))
   for n,rows in e['pageSentences'].items():
    assert int(n)<4 or all(r.get('regions') for r in rows)
    for r in rows:
     for w in r.get('words',[]):
      assert w['text'].lower() in m['dictionary'],w
      x,y,a,b=w['rect']
      assert any(l<=x+a/2<=l+i and t<=y+b/2<=t+j for l,t,i,j in r['regions'])
 print('OK',p)
