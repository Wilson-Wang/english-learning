from a import *
import subprocess
for k,(f,_) in sorted(books.items()):
 if P(k+'.title').exists():continue
 b=subprocess.check_output(['./titlecpu',f,k])
 P(k+'.title').write_bytes(b)
