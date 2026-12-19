from a import *
import subprocess
for k,(f,_) in sorted(books.items()):
 if k[1]=="1" or P(k+'.title').exists():continue
 b=subprocess.check_output(['./title2',f,k])
 P(k+'.title').write_bytes(b)
