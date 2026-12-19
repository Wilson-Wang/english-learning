from pages import *
import collections
d=collections.defaultdict(set)
for l in open('delta'):
 k,n,*_=l.split()
 if k[1]!='1':d[k].add(n)
for k in sorted(d):
 if P(k+'.retry').exists():continue
 P(k+'.retry').write_bytes(subprocess.check_output(['./retry',books[k][0],k,*sorted(d[k])]))
