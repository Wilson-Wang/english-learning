from a import *
import subprocess
for k,(f,_) in sorted(books.items()):
 if P(k+'.raw').exists():continue
 b=subprocess.check_output(['../littlefox-v3/text',f,k+'.jpg'])
 P(k+'.raw').write_bytes(b)
