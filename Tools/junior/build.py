from read import *
import zipfile,sys,collections
sys.path.insert(0,'../textbook')
from build_textbook import locate,TOKEN
lex=json.load(open('lex'))
for pair in """passenger=乘客 yawns=打哈欠 anna=安娜 evans=埃文斯 illustrated=绘图 written=撰写 kirschberg=基尔施贝格 darcy=达西 leabourn=利伯恩 by=由 dogbot=机器狗 baaaa=咩 birdwing=鸟翼蝶 boooohoooohooo=呜呜哭声 grunch=格朗奇 hhhmmm=嗯 ohhhhhh=哦 sinkholes=天坑 strays=流浪动物 zig=齐格 zag=扎格 moo=哞 dad=爸爸 cow=奶牛 rat=老鼠 mum=妈妈 cat=猫 dog=狗 tap=轻拍 bat=蝙蝠 pat=轻拍 sat=坐下了 pig=猪 pirates=海盗 makes=制作 is=是 a=一个 the=这 it=它 i=我 in=在里面 he=他 she=她 on=在上面 to=到 and=和 jump=跳 log=原木 strays=流浪动物 dog’s=狗的 60m=六十米""".split():
 k,v=pair.split('=');lex[k]=dict(meaning=v)
def rows(k,n):
 start,end=bounds(k)[n];dur=round(end-start-.02,3)
 title=P(books[k][0]).stem.split(' ',1)[1]
 if n<4:
  pg=json.load(open(k+'.title'))[n-1][:-1] if P(k+'.title').exists() else []
  if n==1 and k=='F401':
   x,y=pg[12:14];x['text']='Illustrated';x['rect'][2]=y['rect'][0]+y['rect'][2]-x['rect'][0];pg.pop(13)
  for u in pg:
   w=u['text'];u['text']={'Ann1':'Anna','OWIS':'Owls','Wh1t':'What','cyde':'Cycle','Illustr1ted':'Illustrated','1t':'at','nd':'and','ond':'and'}.get(w,w)
   if w=='1' and k in ['N206','F309']:u['text']='a' if k=='N206' else 'I'
  r=[dict(text=title)]
  if n==1:
   r.append(dict(text='Written by Anna Kirschberg'))
   if k[0]=='F':r.append(dict(text='Illustrated by '+('Darcy Leabourn' if k in ['F206','F207'] else 'Anna Evans')))
  for row in r:
   for source in [pg,json.load(open(k+'.raw'))[n-1][:-1]]:
    locate([row],[dict(text=x['text'].rstrip('.!?'),rect=x['rect'])for x in source])
    if row.get('regions'):break
  a=heard(k,n)
 else:
  b,a=read(k,n)
  if (k,n)==('N424',8):b=b[12:]
  if (k,n)==('N524',8):b=b[2:]
  r=[];group=[]
  for i,x in enumerate(b):
   w=x['text'];t=w.rstrip('.!?')
   t={'straze':'strays','pirotes':'pirates','Possenger':'Passenger','moking':'making','yorns':'yawns','Ziggs':"Zig’s" if n==9 else 'Zig','d1nce':'dance'}.get(t,t)
   if not TOKEN.findall(t):continue
   group.append(dict(text=t,rect=x['rect']))
   if (w[-1] in '.!?' and k!='N605' and t not in ['Mrs','Mr','Dr']) or i==len(b)-1:
    row=dict(text=' '.join(u['text'] for u in group)+w[len(w.rstrip('.!?')):])
    locate([row],group);r.append(row);group=[]
  if group:
   row=dict(text=' '.join(u['text'] for u in group));locate([row],group);r.append(row)
 assert r,(k,n)
 tokens=[norm(w) for x in r for w in TOKEN.findall(x['text'])]
 hits={i+m:j+m for i,j,l in SM(None,tokens,[norm(w) for w,s,e in a],autojunk=False).get_matching_blocks() for m in range(l)}
 gaps=[(x+y/2-start,y)for x,y in json.load(open(k+'.sil'))[1] if x>start and x+y<end]
 cuts=[0];idx=0
 for i,row in enumerate(r[:-1]):
  idx+=len(TOKEN.findall(row['text']))
  left=next((a[hits[u]][2] for u in range(idx-1,-1,-1) if u in hits),None)
  right=next((a[hits[u]][1] for u in range(idx,len(tokens))if u in hits),None)
  options=[(p,g) for p,g in gaps if cuts[-1]+.28<p<dur-.28*(len(r)-i-1)]
  if n==1 and len(gaps)>=len(r)-1:cut=sorted(sorted(gaps,key=lambda p:-p[1])[:len(r)-1])[i][0]
  elif left!=None and right!=None:
   goal=(left+right)/2
   cut=min(options,key=lambda z:abs(z[0]-goal)-min(z[1],.9)*.65)[0] if options else goal
   if abs(cut-goal)>1.15:cut=goal
  elif options:cut=max(options,key=lambda z:z[1])[0]
  else:cut=left or right or 0
  cuts.append(round(cut,3))
 cuts.append(dur)
 if (k,n)==('N322',10):cuts=[0,3.62,5.78,8.14,dur]
 if (k,n)==('N620',4):cuts=[0,2.35,3.73,4.87,5.83,6.9,dur]
 if (k,n)==('F511',8):cuts=[0,4.77,6.92,11.72,12.95,dur]
 if any(b-a<.24 for a,b in zip(cuts,cuts[1:])):
  print('CHECK',k,n,cuts,[x['text'] for x in r])
  if len(gaps)>=len(r)-1:cuts=[0]+sorted(round(x,3)for x,y in sorted(gaps,key=lambda z:-z[1])[:len(r)-1])+[dur]
  else:raise ValueError(k,n)
 for row,a,b in zip(r,cuts,cuts[1:]):row.update(start=a,end=b)
 return r
for code,sid,name in [('N','junior-science','Junior科普'),('F','junior-stories','Junior故事')]:
 assets={};eps=[];terms=set();stats=collections.Counter()
 for k,(pdf,mp) in sorted(books.items()):
  if k[0]!=code:continue
  pre='episodes/'+k+'/'
  e=dict(id=k,title='Phase '+k[1]+' · '+k[2:]+' '+P(pdf).stem.split(' ',1)[1],pdf=pre+'book.pdf',cover=pre+'cover.jpg',orientation='portrait',pageOrientation={str(i):'portrait' for i in range(1,13)},pageSentences={},pageAudio={})
  eps.append(e);assets[e['pdf']]=pdf;assets[e['cover']]=k+'.jpg'
  for n in bounds(k):
   audio=pre+str(n)+'.mp3';assets[audio]=k+'-'+str(n)+'.mp3';e['pageAudio'][str(n)]=audio
   rs=rows(k,n);e['pageSentences'][str(n)]=rs;stats['audio']+=1
   for r in rs:
    stats['rows']+=1;stats['words']+=len(r.get('words',[]))
    if not r.get('words'):
     stats['introMiss' if n<4 else 'bodyMiss']+=1
     if n>3:print('MISS',k,n,r['text'])
    terms.update(w.lower()for w in TOKEN.findall(r['text']))
 dic={}
 for w in terms:
  t=norm(w)
  if t in lex:dic[w]=lex[t]
  elif t.endswith("'s") and t[:-2] in lex:dic[w]=dict(meaning=lex[t[:-2]]['meaning']+'的')
  elif t.isdigit():dic[w]=dict(meaning='数字'+t)
 print(name,len(eps),stats,len(dic),sorted(terms-set(dic)))
 m=dict(formatVersion=3,seriesId=sid,title=name,cover=eps[0]['cover'],episodes=eps,dictionary=dic)
 P(code+'.manifest').write_text(json.dumps(m,ensure_ascii=False,separators=(',',':')))
 if 'zip' in sys.argv:
  with zipfile.ZipFile(name+'-v3.zip','w',allowZip64=False) as z:
   z.write(code+'.manifest','manifest.json');z.write('../littlefox-v3/LICENSE','ECDICT-LICENSE.txt')
   for a,f in assets.items():z.write(f,a)
