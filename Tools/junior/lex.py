from read import *
import csv,collections
terms=collections.Counter()
for k,(f,_) in books.items():
 for n in range(4,11):terms.update(norm(x['text'])for x in read(k,n)[0])
 terms.update(norm(x)for x in P(f).stem.split()[1:])
terms.update('anna kirschberg written by illustrated evans'.split())
by={}
for row in csv.DictReader(open('../littlefox-v3/dict.csv')):
 w=row['word'].lower()
 if w not in terms or w in by:continue
 s=row['translation'].split('\\n')[0]
 s=re.sub(r'^([a-zA-Z. /]+\.|\[.*?\])\s*','',s)
 if not re.search('[一-龥]',s):continue
 by[w]={'meaning':re.split('[,，;；]',s)[0][:40]}
 if row['phonetic']:by[w]['ipa']='/'+row['phonetic']+'/'
P('lex').write_text(json.dumps(by,ensure_ascii=False))
print(' '.join(sorted(set(terms)-set(by))))
