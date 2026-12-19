from a import *
import subprocess
for k,(f,_) in sorted(books.items()):
 if P(k+'.title').exists():continue
 b=subprocess.check_output(['./title',f,k])
 P(k+'.title').write_bytes(b)
