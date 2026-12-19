import json,subprocess
from pathlib import Path as P
def cut(code,page,order,times,clip=True):
 name=('BatAndFriends' if code[0]=='B' else 'MagicMarker');n=code[1:]
 p=P('Tools/littlefox-v3/%s-%s-%03d.json'%(name,n,page));r=json.load(open(p))[0]
 if code=='M017':r[1]['text']='I’m Mrs. Black.'
 if clip:subprocess.run(['ffmpeg','-loglevel','error','-y','-i',str(next(P('../LittleFox',name,'mp3').glob(n+'_*mp3'))),'-ss',str(times[0]),'-t',str(times[-1]-times[0]),'-q:a','2',str(p.with_suffix('.mp3'))],check=True)
 assert len(times)==len(order)+1
 out=[dict(text=r[int(i)]['text'],start=round(a-times[0],3),end=round(b-times[0],3)) for i,a,b in zip(order,times,times[1:])]
 p.write_text(json.dumps([out,[]],ensure_ascii=False))
cut('B009',4,'01',[30.45,34.2,36.6])
cut('B031',7,'012',[56.6,60.2,67,71])
cut('B031',8,'012',[72.5,75.8,79.98,83])
cut('B043',3,'012',[13,18.7,22.43,26.3])
cut('B043',4,'012',[26.3,27.9,29.4,36.1])
cut('M008',9,'2301',[49,51.1,52.3,54,56.5])
cut('M046',7,'01',[44.55,47.15,48.6])
cut('M047',2,'012',[12,13.2,13.85,16])
cut('M047',4,'10',[18.92,20.8,24])
cut('M049',5,'201',[25.1,27.85,30.04,32.85])
cut('M050',9,'3012',[53.4,55.6,58,58.85,60.7])
cut('M051',2,'23401',[12,12.84,13.59,15.34,17,19.4])
cut('M067',4,'0123',[0,1.98,4.41,7.14,10.94],False)
cut('B042',2,'0123',[28.9,30.64,32,36,42.4])
cut('B023',7,'012',[62.88,63.71,64.49,67])
cut('M017',6,'0413',[41.55,43.1,44.55,46.37,48.13])
cut('M060',15,'120',[131.9,134,136.01,137.94])
