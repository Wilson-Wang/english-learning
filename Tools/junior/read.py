from pages import *
from difflib import SequenceMatcher as SM
def norm(w):return re.sub("[^a-z0-9']",'',w.lower().replace('’',"'"))
def read(k,n):
 pg=json.load(open(k+'.ocr'))[n-1][:-1]
 raw=json.load(open(k+'.raw'))[n-1][:-1]
 src=heard(k,n)
 a=[norm(w) for w,s,e in src]
 bottom=[x for x in pg if .42<x['rect'][1]<.94 and x['rect'][3]>.018]
 if k[1]=='1':bottom=[x for x in bottom if x['rect'][1]>.77]
 else:
  bottom.sort(key=lambda x:x['rect'][1],reverse=True)
  for i in range(1,len(bottom)):
   if bottom[i-1]['rect'][1]-bottom[i]['rect'][1]>(.124 if k[1]<'5' else .099):
    bottom=bottom[:i];break
 b=[x for x in pg if x in bottom]
 fix={'d1nce':'dance','lamo':'lamb','climo':'climb','601':'log','dun!':'jump','olso':'also','dre':'are','ore':'are','ot':'at','ond':'and','Tste?':'Taste?'}
 for x in b:
  w=x['text']
  if w in fix and (k[1]=='1' or norm(fix[w]) in a):x['text']=fix[w]
 if k=='N624' and n==9:b=b[next(i for i,x in enumerate(b) if x['text']=='The'):]
 if k=='N609' and n==9:b=b[6:next(i for i,x in enumerate(b) if x['text']=='OZ')]+b[:6]
 if k=='F212' and n==9:b=[x for x in b if norm(x['text'])!='fios']
 if P(k+'.retry').exists():
  alt=json.load(open(k+'.retry'))[n-1][:-1]
  for x in alt:
   r=x['rect'];r[1]=.4+.55*r[1];r[3]*=.55
  alt=[x for x in alt if .56<x['rect'][1]<.94]
  score=lambda l:SM(None,[norm(x['text'])for x in l],a,autojunk=False).ratio()
  if alt and (score(alt)>score(b)+.025 or (k,n) in [('F208',8),('F303',8)]):b=alt
 v=[norm(x['text']) for x in b]
 if k[1]!='1':
  for op,i,j,u,z in SM(None,v,a,autojunk=False).get_opcodes():
   if op=='replace' and j-i==z-u:
    for t,l in zip(range(i,j),range(u,z)):
     if a[l] and (SM(None,v[t],a[l]).ratio()>=.6 or v[t] in ['o','l','i','0','1','c','q','s','nd','ot','te','fo','ct','ore','om','on','os','ol','lo','a','he']) and (not v[t] in ['a','i','on','he'] or a[l] in [norm(w['text']) for w in raw]):
      if v[t]!=a[l] and not (len(v[t])>2 and v[t] in [norm(w["text"])for w in raw]):b[t]['text']=src[l][0].strip('.,?!“”"')+b[t]['text'][len(b[t]['text'].rstrip('!?.')):]
 return b,src
if __name__=='__main__':
 for k in sorted(books):
  if not P(k+'.ocr').exists():continue
  try:asr(k)
  except:continue
  for n in range(4,11):
   b,a=read(k,n);v=[norm(x['text']) for x in b];w=[norm(x[0])for x in a]
   if k[1]=='1' or SM(None,v,w).ratio()<.72 or not b:print(k,n,' '.join(x['text']for x in b),'|',' '.join(w))
