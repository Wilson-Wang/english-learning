import pickle
from align import HERE
from stage1_pictures import pages
from stage1_captions import align

dest=HERE/'cache'/'stage1_aligned';dest.mkdir(parents=True,exist_ok=True)
for number in range(1,61):
    out=dest/f'{number:02}.pickle'
    if out.exists():continue
    result=pages(number) if number<=12 else align(number)
    out.write_bytes(pickle.dumps(result))
    print(number,len(result),sum('issue' in p for p in result),flush=True)
print('STAGE 1 ALIGNED',flush=True)
