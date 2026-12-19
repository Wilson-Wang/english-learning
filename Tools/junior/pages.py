from a import *
import re,subprocess
def bounds(k):
 dur,g=json.load(open(k+'.sil'))
 if k=='N506':g=[(a,b)for a,b in g if not 42<a<44]
 if k in ['F501','F609']:g=[(a,b)for a,b in g if a>4]
 n=6 if k[1]=='1' else 8
 cuts=[0]+sorted(round(a+b/2,3) for a,b in sorted(g,key=lambda x:-x[1])[:n])+[dur]
 return dict(zip(([1,3] if n==8 else [])+list(range(4,11)),zip(cuts,cuts[1:])))
def asr(k):
 return json.load(open(k+'.story' if k[0]=='F' else 'F'+k[1:]+'.asr'))
def heard(k,n):
 a,b=bounds(k)[n]
 return [(w,s-a,e-a) for w,s,e in asr(k) if a<=(s+e)/2<b]
if __name__=='__main__':
 for k,(pdf,mp) in sorted(books.items()):
  args=['ffmpeg','-nostdin','-loglevel','error','-y','-i',mp]
  for i,(a,b) in bounds(k).items():
   args+=['-ss',str(a),'-t',str(b-a),'-map','0:a:0','-ac','1','-ar','44100','-b:a','96k',k+'-'+str(i)+'.mp3']
  subprocess.run(args,check=True)
