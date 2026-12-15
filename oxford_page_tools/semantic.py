import json,struct
from pathlib import Path
import numpy as np
import torch
import torch.nn.functional as F
from tokenizers import Tokenizer

class Encoder:
    def __init__(self):
        root=next((Path.home()/'.cache/huggingface/hub/models--sentence-transformers--all-MiniLM-L6-v2/snapshots').iterdir())
        self.tokenizer=Tokenizer.from_file(str(root/'tokenizer.json'))
        self.tokenizer.enable_truncation(max_length=256)
        self.tokenizer.enable_padding()
        with (root/'model.safetensors').open('rb') as f:
            size=struct.unpack('<Q',f.read(8))[0];header=json.loads(f.read(size));data=f.read()
        self.weights={}
        for key,item in header.items():
            if key=='__metadata__' or item['dtype']!='F32':continue
            a,b=item['data_offsets'];self.weights[key]=torch.from_numpy(np.frombuffer(data[a:b],dtype='<f4').copy().reshape(item['shape']))
        torch.set_num_threads(2)

    def encode(self,texts):
        if not texts:return np.empty((0,384))
        batches=[];w=self.weights
        def linear(x,k):return F.linear(x,w[k+'.weight'],w[k+'.bias'])
        def norm(x,k):return F.layer_norm(x,(384,),w[k+'.weight'],w[k+'.bias'],1e-12)
        with torch.inference_mode():
            for off in range(0,len(texts),32):
                enc=self.tokenizer.encode_batch(texts[off:off+32]);ids=torch.tensor([e.ids for e in enc]);mask=torch.tensor([e.attention_mask for e in enc]);n=ids.shape[1]
                x=F.embedding(ids,w['embeddings.word_embeddings.weight'])+w['embeddings.position_embeddings.weight'][:n]+w['embeddings.token_type_embeddings.weight'][0]
                x=norm(x,'embeddings.LayerNorm')
                for i in range(6):
                    p=f'encoder.layer.{i}'
                    q,k,v=[linear(x,p+'.attention.self.'+name).reshape(len(ids),n,12,32).transpose(1,2) for name in ('query','key','value')]
                    att=F.scaled_dot_product_attention(q,k,v,attn_mask=mask[:,None,None,:].bool())
                    att=att.transpose(1,2).reshape(len(ids),n,384)
                    x=norm(x+linear(att,p+'.attention.output.dense'),p+'.attention.output.LayerNorm')
                    x=norm(x+linear(F.gelu(linear(x,p+'.intermediate.dense')),p+'.output.dense'),p+'.output.LayerNorm')
                pooled=(x*mask[:,:,None]).sum(1)/mask.sum(1)[:,None]
                batches.append(F.normalize(pooled,dim=1).numpy())
        return np.concatenate(batches)
