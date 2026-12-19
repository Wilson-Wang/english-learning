from pathlib import Path as P
import json,re,zipfile,sys,collections
from Tools.textbook.build_textbook import TOKEN,normalize,locate
d=P('Tools/littlefox-v3')
lex=json.loads((d/'lex').read_text())
if (d/'extra').exists():
 for l in (d/'extra').read_text().split():
  k,v=l.split('=');lex[k]={'meaning':v}
def mapping(rows,raw):
 a=[w for w in raw if not w['text'].isdigit() or w['rect'][1]<.89 or any(w['text'] in r['text'] for r in rows)]
 if not a:return
 tokens=[TOKEN.findall(r['text']) for r in rows]
 flat=[normalize(t) for ts in tokens for t in ts]
 if not flat:return
 def val(w):return normalize(w['text'])
 if key.startswith('Journey'):
  for x in a:
   if x['rect'][2]>.45 and x['rect'][0]<.2 and len(x['text'])<=3:
    x['text']=x['text'][0];x['rect'][2]=min([y['rect'][0]-x['rect'][0] for y in a if y['rect'][0]>x['rect'][0]+.015 and abs(y['rect'][1]-x['rect'][1])<.01]+[.1])
  if key.endswith('-004') and a and val(a[0])==flat[0][1:]:
   x=a[0];x['text']=flat[0];x['rect'][2]+=x['rect'][0]-.1356;x['rect'][0]=.1356
 if key=='JourneyToTheWest-071-003':a[0]['text']='’m'
 if key=='JourneyToTheWest-093-003':
  a[0]['text']='doesn’t'
 if key=='JourneyToTheWest-104-003':
  b=a[0]['rect'];b[2]+=b[0]-.135;b[0]=.135;a[0]['text']='The'
 if key=='JourneyToTheWest-106-012':
  for w in a:
   if val(w)=='bags':w['text']='bag'
 if len(flat[0])>1:
  for i,x in enumerate(a):
   if val(x)!=flat[0][0]:continue
   j=next((j for j,y in enumerate(a) if val(y)==flat[0][1:] and abs(y['rect'][1]-x['rect'][1])<.06 and 0<y['rect'][0]-x['rect'][0]<.1),None)
   if j is not None:
    y=a[j];r=x['rect'];b=y['rect'];y['text']=flat[0];y['rect']=[r[0],b[1],b[0]+b[2]-r[0],b[3]];a.pop(i);break
 if key.startswith('Journey') and False:
  a.sort(key=lambda x:x['rect'][1])
  groups=[]
  for w in a:
   if not groups or w['rect'][1]-groups[-1][0]['rect'][1]>.012:groups.append([])
   groups[-1].append(w)
  a=[w for g in groups for w in sorted(g,key=lambda x:x['rect'][0])]
 for row,ts in zip(rows,tokens):
  if not ts:continue
  v=[val(x) for x in a];t=[normalize(x) for x in ts]
  idx=next((i for i in range(len(a)) if v[i:i+len(t)]==t),None)
  if idx is not None:
   locate([row],a[idx:idx+len(t)]);del a[idx:idx+len(t)]
 for row,ts in zip(rows,tokens):
  if row.get('words') or not ts:continue
  v=[val(x) for x in a];t=[normalize(x) for x in ts]
  if ''.join(v)==''.join(t) and len(v)==len(t):
   locate([row],[dict(text=w,rect=x['rect']) for w,x in zip(ts,a)]);a=[]
  if not row.get('words') and not (collections.Counter(t)-collections.Counter(v)):
   picked=[]
   for u in t:
    i=v.index(u);picked.append(a.pop(i));v.pop(i)
   locate([row],picked)
  if not row.get('words'):print('MISS',key,row['text'],'|',' '.join(v)[:150])
for name,slug,title in [('BatAndFriends','bat-and-friends','Bat and Friends'),('MagicMarker','magic-marker','Magic Marker'),('JourneyToTheWest','journey-to-the-west','Journey to the West')]:
 if len(sys.argv)>1 and name not in sys.argv:continue
 base=P('../LittleFox',name);eps=[];assets={};terms=collections.Counter();count=0;pending=0
 for pdf in sorted((base/'pdf').glob('*.pdf')):
  id=pdf.name[:3];key=name+id;pre='episodes/'+id+'/'
  pages=json.loads((d/(key+'.pdfjson')).read_text());dirs={str(i+1):a.pop()['orientation'] for i,a in enumerate(pages)}
  ep=dict(id=id,title=pdf.stem.split('_',2)[-1],pdf=pre+'book.pdf',cover=pre+'cover.jpg',orientation=dirs['1'] if len(set(dirs.values()))==1 else 'mixed',pageOrientation=dirs,pageAudio={},pageSentences={})
  assets[ep['pdf']]=pdf;assets[ep['cover']]=d/(key+'.jpg')
  for mp in sorted((base/'page_audio'/pdf.stem).glob('page-*.mp3')):
   num=int(mp.stem[-3:]);key=name+'-'+id+'-%03d'%num;src=d/(key+'.json')
   if not src.exists():pending+=1;continue
   rows,issues=json.loads(src.read_text());count+=len(rows)
   for row in rows:
    for k,v in [('happenedto','happened to'),('morechocolate','more chocolate'),('thousandsof','thousands of'),('engineon','engine on'),('It ’s','It’s'),('It isa peach','It is a peach'),('Y ay','Yay'),('Let’sget','Let’s get'),('youbecause','you because'),('havea magic','have a magic'),('newhome','new home'),('atthe','at the'),('youand','you and'),('andthe','and the'),('LindaRogers','Linda Rogers')]:row['text']=row['text'].replace(k,v)
   mapping(rows,pages[num-1])
   for row in rows:terms.update(t.lower() for t in TOKEN.findall(row['text']))
   path=pre+mp.name;assets[path]=src.with_suffix('.mp3') if src.with_suffix('.mp3').exists() else mp
   ep['pageAudio'][str(num)]=path;ep['pageSentences'][str(num)]=rows
  eps.append(ep)
 dic={}
 for w in terms:
  k=normalize(w)
  if k in lex:dic[w]=lex[k]
  elif w in lex:dic[w]=lex[w]
  elif k.endswith("'s") and k[:-2] in lex:dic[w]=dict(meaning=lex[k[:-2]]['meaning']+'的')
  elif w.isdigit():dic[w]=dict(meaning='数字'+w)
  else:print('WORD',w,terms[w])
 print('TOTAL',name,len(eps),sum(len(e['pageOrientation']) for e in eps),sum(len(e['pageAudio']) for e in eps),count,sum(terms.values()),len(dic),pending)
 m=dict(formatVersion=3,seriesId=slug,title=title,cover=eps[0]['cover'],episodes=eps,dictionary=dic)
 (d/(name+'.manifest')).write_text(json.dumps(m,ensure_ascii=False,separators=(',',':')))
 if len(sys.argv)>1 and not pending:
  with zipfile.ZipFile(d/(('Journey-to-the-West' if name=='JourneyToTheWest' else name)+'-v3.zip'),'w',allowZip64=False) as z:
   z.write(d/(name+'.manifest'),'manifest.json');z.write(d/'LICENSE','ECDICT-LICENSE.txt')
   for k,v in assets.items():z.write(v,k)
