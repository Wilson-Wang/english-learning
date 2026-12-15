from west_paths import SOURCE, WORK
import json
from pathlib import Path
root=WORK/'repaired'
def get(n,p):
    path=root/(n+'.json')
    data=json.loads(path.read_text())
    return path,data,data['pages'][str(p)]
def save(path,data): path.write_text(json.dumps(data,ensure_ascii=False))
def row(text,start,end): return dict(text=text,start=start,end=end)
p,d,r=get('023',11)
r[0]['start']=0.9
r.insert(0,row('on the back.',0,0.8))
save(p,d)
p,d,r=get('069',7)
r[0]=row('He ran down the mountain.',3.9,5.16)
r[0:0]=[row('head.',0,0.45),row('“It hurts!',0.5,1.3),row('It hurts!”',1.35,2.3)]
save(p,d)
p,d,r=get('080',6)
r[0]=row('The Tang Monk gasped.',0,2.7)
r[1:2]=[row('“Is that the Thunderclap Monastery?”',3,4.8),row('“It might be,” said Bajie.',5.5,7.8)]
save(p,d)
p,d,r=get('093',9)
r[1:2]=[row('He pulled out his iron bar.',3.5,5),row('“Shall I come out now?” asked the monkey.',5.8,8.3),row('“Um, yes,” said the lion.',9.3,12.28)]
r[-2:-1]=[row('The lion bit down hard on the bar.',25.4,27.48),row('Crack!',27.5,28.1)]
r[-1]['start']=28.2
save(p,d)
