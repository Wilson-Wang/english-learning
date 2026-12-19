from a import *
import subprocess
for k,(f,_) in sorted(books.items(),reverse=True):
 if P(k+'.ocr').exists():continue
 b=subprocess.check_output(['./ocr',f,k])
 P(k+'.ocr').write_bytes(b)
