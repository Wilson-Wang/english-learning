import json
import re
import sys
from pathlib import Path
from pypdf import PdfReader

pdf = PdfReader(sys.argv[1])
episode = Path(sys.argv[1]).name[:3]
pages = []
for page in pdf.pages:
    parts = []
    left, bottom, right, top = map(float, page.mediabox)
    def collect(text, cm, tm, font, size):
        x = tm[4] * cm[0] + tm[5] * cm[2] + cm[4]
        y = tm[4] * cm[1] + tm[5] * cm[3] + cm[5]
        if left <= x <= right and bottom <= y <= top and text.strip():
            parts.append((text, x, y, size))
    page.extract_text(visitor_text=collect)
    # Some opening letters are drawn as separate drop caps after the body.
    if parts:
        first = parts[0]
        for index, (text, x, y, size) in enumerate(parts[1:], 1):
            if re.fullmatch(r'[A-Z]', text.strip()) and size > first[3] * 1.5 and x < first[1] and abs(y - first[2]) < 35:
                parts[0] = (text.strip() + first[0], *first[1:])
                parts.pop(index)
                break
    page_text = ''.join(text for text, x, y, size in parts if not re.fullmatch(r'\s*\d+(?:\s+\d+)*\s*', text)).strip()
    page_text = page_text.replace('T h e  e l e p h a n t  s m i l e d .  “ I t ’ s  t h e  p e r f e c t  p l a n . ”', 'The elephant smiled. “It’s the perfect plan.”')
    page_text = page_text.replace('didfind', 'did find')
    if episode == '006' and len(pages) == 6:
        page_text = re.sub(r'(He shook his head\.\s*“)This$', r'\1His', page_text)
    if episode == '044':
        page_text = re.sub(r'(spirit is calling me\.\s*)I must go\.', r'\1Let us go.', page_text)
    if episode == '059' and len(pages) == 12:
        page_text = re.sub(r'(“Hello!”)away\.$', r'\1', page_text)
    if episode == '106' and len(pages) == 11:
        page_text = re.sub(r'\b(the monk\s+and the\s+|turned the\s+)bags\b', r'\1bag', page_text)
    pages.append(page_text)
print(json.dumps(pages))
