from difflib import SequenceMatcher


def refine(pages, matches, transcript, edge_size=2):
    heard = [w['text'] for w in transcript]
    previous = -1
    for page, match in zip(pages, matches):
        if 'start' not in match: continue
        ref = page['tokens']
        size = min(edge_size, len(ref))
        starts, ends = [], []
        for i in range(previous + 1, len(heard) - size + 1):
            if heard[i:i+size] == ref[:size] and abs(transcript[i]['start'] - match['start']) <= 8:
                starts.append(i)
            if heard[i:i+size] == ref[-size:] and abs(transcript[i+size-1]['end'] - match['end']) <= 8:
                ends.append(i+size-1)
        options = [(a,b) for a in starts for b in ends if b >= a+size-1]
        if not options: continue
        def score(pair):
            a,b = pair
            similarity = SequenceMatcher(None, ref, heard[a:b+1], autojunk=False).ratio()
            distance = abs(transcript[a]['start']-match['start']) + abs(transcript[b]['end']-match['end'])
            return similarity - .008 * distance
        a,b = max(options, key=score)
        start = max(0, transcript[a]['start'] - .08)
        end = transcript[b]['end'] + .08
        if previous >= 0:
            start = max(start, (transcript[previous]['end'] + transcript[a]['start']) / 2)
        match['start'], match['end'] = round(start,3), round(end,3)
        previous = b
    return matches
