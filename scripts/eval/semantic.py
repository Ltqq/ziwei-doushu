"""Contrast matched and shuffled references per topic using a local BGE Chinese encoder."""
import argparse
import json
from pathlib import Path
import numpy as np
import onnxruntime as rt
from tokenizers import Tokenizer


def embed(texts, folder):
    tok = Tokenizer.from_file(str(folder / 'tokenizer.json'))
    tok.enable_truncation(max_length=162)
    tok.enable_padding()
    opts = rt.SessionOptions()
    opts.intra_op_num_threads = 2
    session = rt.InferenceSession(str(folder / 'model_quantized.onnx'), opts, providers=['CPUExecutionProvider'])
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
        scores.extend(dict(k=rows[i]['k'], topic=topic, matched=float(a), other=float(b), rank=int(c))
                      for i,a,b,c in zip(ids,hits,others,rank))
    return scores


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('input',type=Path)
    parser.add_argument('model',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    rows = [json.loads(line) for line in args.input.read_text().splitlines()]
    vectors = embed([r[k] for r in rows for k in ('local','ref')],args.model).reshape(len(rows),2,-1)
    scores = evaluate(rows,vectors)
    def report(group):
        matched = np.mean([s['matched'] for s in group])
        other = np.mean([s['other'] for s in group])
        return dict(n=len(group),matched=float(matched),other=float(other),gap=float(matched-other),
                    top10=int(sum(s['rank']<=10 for s in group)))
    summary = {topic:report([s for s in scores if s['topic']==topic]) for topic in sorted(set(r['topic'] for r in rows))}
    summary['overall']=report(scores)
    args.output.write_text(json.dumps(dict(summary=summary,rows=scores),indent=2))
    print(summary['overall'])
