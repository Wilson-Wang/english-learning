import pickle,re
from align import ROOT,HERE,prepare
from cut import encode

# First and last spoken word timestamps checked against the corresponding PDF page.
RECOVER={
 (2,8,3):(32.9,34.7,'The baby-sitter came.'),
 (2,12,3):(32.9,34.8,'It was Kipper’s birthday.'),
 (2,26,8):(33.4,35.1,'She took Mum’s ear-ring.'),
 (2,31,4):(44.3,46.5,'Floppy barked and barked.'),
 (3,2,4):(43.9,45.7,'Wilf and Wilma were happy.'),
 (3,3,3):(35.2,37.3,'Wilf and Wilma were at the pond.'),
 (3,9,6):(58.7,60.2,'Wilf played on the rocket.'),
 (3,13,15):(105.8,106.5,'Look at me!\n［PDF： “Look at me!” he said.；旁白可能省略引述语，待试听］'),
 (3,15,4):(42.4,43.8,'Mum looked in the drawer.\n［PDF：Mum looked in a drawer.；旁白用词待试听］'),
 (3,19,12):(121.4,123.3,'The dads cooked sausages.\n［PDF：The dads cooked burgers.；按旁白转写］'),
 (3,24,10):(81.7,84.5,'Come on, Kipper, said Mum.'),
 (3,24,14):(110.5,112.9,'Come and help, said everyone.\n［旁白识别有歧义，待试听］'),
 (4,4,8):(32.8,34.9,'Yasmin went to Gran’s.'),
 (4,13,13):(128.7,132.3,'Oh no! gasped Mum. Help me get the boat.'),
 (4,17,3):(49.3,51.1,'Dad bought a camcorder.'),
 (4,17,17):(158.2,160.1,'Dad let her use the camcorder.'),
 (4,22,13):(127.8,134.0,'Stop it! shouted Anneena. Stop it! shouted Anneena’s mum.'),
 (5,23,22):(252.9,258.1,'Hooray! everyone called. It’s not far now!\n［Hooray 的旁白转写待试听］'),
}

for stage in range(2,10):
    folder=ROOT/f'Stage {stage}';dest=HERE/'final_standard'/f'Stage {stage}'
    if not dest.exists():continue
    audit=dest/'复核记录.md';lines=audit.read_text(encoding='utf-8').splitlines()
    for (s,n,page),(start,end,text) in RECOVER.items():
        if s!=stage:continue
        pdf=next(folder.glob(f'{s}-{n:02}*.pdf'));audio=next(folder.glob(f'{s}-{n:02}*.mp3'))
        out=dest/pdf.stem
        encode((audio,out,page,start-.08,end+.12,text))
        for i,line in enumerate(lines):
            if not line.startswith('- '+pdf.name+'：'):continue
            line=re.sub(r'；'+f'{page:03} 未切[^；]*','',line)
            if '待试听' in text:line+=f'；{page:03} 转写待复核'
            lines[i]=line
    if stage==3:
        for i,line in enumerate(lines):
            if line.startswith('- 3-13 '):lines[i]=re.sub(r'；009 未切[^；]*','',line)
    lines=[x for x in lines if not x.startswith('统计：')]
    audit.write_text('\n'.join(lines).rstrip()+'\n',encoding='utf-8')
