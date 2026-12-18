"""Contrast matched and shuffled references per topic using a local BGE Chinese encoder."""
from functools import lru_cache
import argparse
import json
from pathlib import Path
import numpy as np
import onnxruntime as rt
from tokenizers import Tokenizer


@lru_cache(maxsize=1)
def encoder(folder):
    tok = Tokenizer.from_file(str(folder / 'tokenizer.json'))
    tok.enable_truncation(max_length=162)
    tok.enable_padding()
    opts = rt.SessionOptions()
    opts.intra_op_num_threads = 2
    session = rt.InferenceSession(str(folder / 'model_quantized.onnx'), opts, providers=['CPUExecutionProvider'])
    return tok,session


def embed(texts,folder):
    tok,session=encoder(folder)
    vectors = []
    for i in range(0, len(texts), 16):
        batch = tok.encode_batch(texts[i:i+16])
        x = {'input_ids': np.array([b.ids for b in batch], dtype=np.int64),
             'attention_mask': np.array([b.attention_mask for b in batch], dtype=np.int64),
             'token_type_ids': np.array([b.type_ids for b in batch], dtype=np.int64)}
        cls = session.run(None,x)[0][:,0,:]
        vectors.append(cls / np.linalg.norm(cls, axis=1, keepdims=True))
    return np.vstack(vectors)


def evaluate(rows, vectors):
    by_topic = {}
    for i,r in enumerate(rows):
        by_topic.setdefault(r['topic'], []).append(i)
    scores = []
    for topic, ids in by_topic.items():
        if len(ids)<2:
            raise ValueError('每个主题需要至少两张命盘')
        similarities = vectors[ids,0] @ vectors[ids,1].T
        hits = np.diag(similarities)
        others = (similarities.sum(axis=1)-hits)/(len(ids)-1)
        rank = (similarities > hits[:,None]).sum(axis=1)+1
        ties = (similarities == hits[:,None]).sum(axis=1)
        scores.extend(dict(k=rows[i]['k'], topic=topic, matched=float(a), other=float(b), rank=int(c),ties=int(t))
                      for i,a,b,c,t in zip(ids,hits,others,rank,ties))
    return scores


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('input',type=Path)
    parser.add_argument('model',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--field',default='local',choices=('local','baseline'))
    parser.add_argument('--shared',action='store_true',help='计算一次全部不同文本，基线与新版共用参考向量')
    args = parser.parse_args()
    rows = [json.loads(line) for line in args.input.read_text().splitlines()]
    if args.shared:
        # Dynamic quantization depends on the batch. Embed each distinct string once for both runs.
        texts=sorted({r[key] for r in rows for key in ('ref','local','baseline')})
        lookup=dict(zip(texts,embed(texts,args.model)))
        def score(field):
            vectors=np.array([[lookup[r[field]],lookup[r['ref']]] for r in rows])
            return evaluate(rows,vectors)
    else:
        def score(field):
            vectors=embed([r[k] for r in rows for k in (field,'ref')],args.model).reshape(len(rows),2,-1)
            return evaluate(rows,vectors)
    def report(group):
        matched = np.mean([s['matched'] for s in group])
        other = np.mean([s['other'] for s in group])
        return dict(n=len(group),matched=float(matched),other=float(other),gap=float(matched-other),
                    ties=sum(s['ties']>1 for s in group),
                    worst_top10=sum(s['rank']+s['ties']-1<=10 for s in group),
                    worst_top1=sum(s['rank']==s['ties']==1 for s in group),
                    top1=int(sum(s['rank']==1 for s in group)),top5=int(sum(s['rank']<=5 for s in group)),mrr=float(np.mean([1/s['rank'] for s in group])),top10=int(sum(s['rank']<=10 for s in group)))
    def summary(scores):
        groups={topic:report([s for s in scores if s['topic']==topic]) for topic in sorted(set(r['topic'] for r in rows))}
        groups['overall']=report(scores)
        return groups
    if args.shared:
        data={key:summary(score(key)) for key in ('baseline','local')}
        for key in data: print(key,data[key]['overall'])
    else:
        scores=score(args.field)
        data=dict(summary=summary(scores),rows=scores)
        print(data['summary']['overall'])
    args.output.write_text(json.dumps(data,indent=2)+'\n')
