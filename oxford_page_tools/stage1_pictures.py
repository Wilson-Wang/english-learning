import pickle
from align import HERE, audio_words, words

# Each anchor starts the narration for the corresponding physical PDF page.
ANCHORS = {
 1: (2, ['It was Kipper’s first day', 'Kipper was shy', 'Kipper played in the home corner', 'Kipper cooked a Lego stew', 'It was time to go home'], 90),
 2: (2, ['Chip and Kipper got up', 'Kipper started to get dressed', 'Kipper began to pull', 'Everyone was ready', 'Chip Biff and Kipper planned'], 104),
 3: (2, ['Kipper wheeled the road ripper', 'Kipper crushed some', 'Kipper whizzed round', 'Oh no Kipper bumped', 'Everyone decided'], 102),
 4: (3, ['Dad took Kipper', 'Dad and Kipper went', 'Come on you’ll like', 'Dad and Kipper had', 'I don’t want shampoo', 'After the shampooing', 'Snip snip', 'Dad and Kipper were really pleased'], 91),
 5: (3, ['Mom and Kipper wrote', 'Kipper left Teddy', 'Come on Kipper', 'Kipper was very upset', 'and couldn’t get to sleep', 'Mom and Kipper went', 'Come on we’re going', 'Mom asked the lady'], 98),
 6: (3, ['Dad took Kipper', 'Choose your books', 'Kipper browsed', 'Wow', 'I’m reading a book', 'Kipper had so many books', 'Decide quickly', 'In the end'], 99),
 7: (2, ['Playing football', 'Biff and Chip decided', 'Biff remembered', 'Dad got a surprise', 'Biff and Chip played'], 110),
 8: (2, ['Dad took Biff and Chip', 'Look at the man juggling', 'Look at them', 'Kipper and Mum were', 'Mum wanted to take'], 123),
 9: (3, ['When the new fridge', 'Can we have the box', 'Mom helped Biff', 'It’s cozy in here', 'When the house was finished', 'Uh oh', 'It rained too much', 'Later that day'], 103),
 10: (3, ['One windy afternoon', 'Fetch it', 'Wow look at the dog', 'Mom Biff and Chip wanted', 'Go fetch a stick', 'Biff threw one more stick', 'Suddenly floppy ran', 'Wow Floppy rescued'], 106),
 11: (3, ['Biff found floppy', 'Go fetch a ball', 'When floppy went', 'he found a spiky', 'Mom Biff and Chip found', 'Mom took Kipper', 'Mom hung the lamp', 'Wow it is a hedgehog'], 111),
 12: (2, ['Dad Mom Biff and Chip looked', 'Dad stood on tiptoe', 'Right there', 'Chip sat on dad’s shoulders', 'Chip put the end', 'Then the apple fell', 'Catch it Mom', 'Floppy crunched it'], 119),
}

APPLE_PDF={2:'Look! There is an apple! Daddy, I want that apple. Mmm... It’s too high to reach. I have a good idea.',
 3:'Little more, daddy, little more. I can’t reach it! It’s too high! Stand on your tiptoes! I have another idea.',
 5:'I’ve almost got it, daddy. You’re very heavy! Chip, be careful!',
 7:'I’ve got it. Oh, no... The apple is falling!',8:'Catch it, mommy! Oops, catch it, Biff! Oops, catch it, Kipper!',
 9:'Floppy is eating the apple! Oh, no, Floppy... It looks so yummy.'}

def pages(number):
    first, anchors, end = ANCHORS[number]
    data = pickle.loads((HERE/'cache'/'stage1'/f'{number:02}.pickle').read_bytes())
    transcript = audio_words(data)
    raw = [w['text'] for segment in data for w in segment['words'] if words(w['text'])]
    heard = [w['text'] for w in transcript]
    if len(raw) != len(heard): raise ValueError((number, 'token count'))
    positions=[]; cursor=0
    for anchor in anchors:
        phrase=words(anchor); size=len(phrase)
        hits=[i for i in range(cursor,len(heard)-size+1) if heard[i:i+size]==phrase]
        if not hits: raise ValueError((number,anchor))
        index=hits[0];positions.append(index);cursor=index+size
    last=max(i for i,w in enumerate(transcript) if w['end']<=end)+1
    positions.append(last)
    result=[]
    for page,(a,b) in enumerate(zip(positions,positions[1:]),first):
        text=' '.join(raw[a:b]).strip()
        text=text[0].upper()+text[1:]
        if text[-1] not in '.!?': text+='.'
        for wrong,right in [('fifth and chip','Biff and Chip'),('wrote on','rode on'),('ground Biff','Well done, Biff'),('Left Chip','said Chip'),('Left Mum','said Mum'),('Yeld Biff','yelled Biff'),('floppy','Floppy'),('Mom','Mum')]:
            text=text.replace(wrong,right)
        note=('［PDF：'+APPLE_PDF[page]+'；按旁白转写］') if number==12 and page in APPLE_PDF else '［无字画面；文字按旁白转写］'
        result.append({'page':page,'text':text+'\n'+note,
            'start':max(0,float(transcript[a]['start'])-.08),'end':float(transcript[b-1]['end'])+.08})
    for left,right in zip(result,result[1:]):
        if left['end']>right['start']:
            boundary=(left['end']+right['start'])/2
            left['end']=right['start']=boundary
    return result
