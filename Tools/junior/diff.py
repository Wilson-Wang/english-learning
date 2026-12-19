from read import *
for k in sorted(books):
 if not P(k+'.ocr').exists() or k[1]=='1':continue
 try:asr(k)
 except:continue
 for n in range(4,11):
  b,a=read(k,n);v=[norm(x['text']) for x in b];w=[norm(x[0])for x in a]
  for op,i,j,u,z in SM(None,v,w,autojunk=False).get_opcodes():
   if op!='equal':print(k,n,i,' '.join(v[i:j]),'|',' '.join(w[u:z]))
