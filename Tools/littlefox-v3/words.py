from pathlib import Path as P
import json,csv,re,zipfile
from Tools.textbook.build_textbook import TOKEN
d=P('Tools/littlefox-v3')
words={w.lower() for p in d.glob('*.pdfjson') for page in json.loads(p.read_text()) for x in page[:-1] for w in [x['text']]}
by={}
for row in csv.DictReader(open(d/'dict.csv')):
 w=row['word'].lower()
 if w not in words or w in by:continue
 s=row['translation'].split('\\n')[0]
 s=re.sub(r'^([a-zA-Z. /]+\.|\[.*?\])\s*','',s)
 if not re.search('[一-龥]',s):continue
 by[w]={'meaning':'；'.join(re.split('[,，;；]',s)[:2])[:40]}
 if row['phonetic']:by[w]['ipa']='/'+row['phonetic']+'/'
by.update(json.loads(zipfile.ZipFile('../LittleFox/import_packages/Cinderella-v3.zip').read('manifest.json'))['dictionary'])
(d/'lex').write_text(json.dumps(by,ensure_ascii=False))
