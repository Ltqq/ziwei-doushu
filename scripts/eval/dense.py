"""Local cosine search across all distinct public summaries and included book paragraphs."""
import argparse
import hashlib
import json
from pathlib import Path
import sqlite3
import subprocess
from http.server import BaseHTTPRequestHandler, HTTPServer
import numpy as np
from semantic import embed


def records(db):
    js = """const {ALL_BOOKS}=require('./lib/classics');
    console.log(JSON.stringify(ALL_BOOKS.flatMap(b=>b.chapters.flatMap(c=>c.paragraphs.map(p=>({id:p.id,text:p.text}))))))"""
    books = json.loads(subprocess.check_output(['node', '--import', 'tsx', '-e', js], cwd=Path(__file__).resolve().parents[2]))
    with sqlite3.connect(db.resolve().as_uri()+'?mode=ro', uri=True) as conn:
        conn.row_factory = sqlite3.Row
        summaries = [dict(r) for r in conn.execute('select topic,text,uses,example from templates order by id')]
    return books, summaries


def fingerprint(folder):
    h = hashlib.sha256()
    for name in ['tokenizer.json','model_quantized.onnx']:
        h.update((folder/name).read_bytes())
    return h.hexdigest()


def main():
    p = argparse.ArgumentParser()
    p.add_argument('model',type=Path)
    p.add_argument('index',type=Path)
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument('--build',type=Path)
    mode.add_argument('--query')
    mode.add_argument('--port',type=int)
    a = p.parse_args()
    digest = fingerprint(a.model)
    if a.build:
        books, summaries = records(a.build)
        rows = books + summaries
        matrix = embed([r['text'] for r in rows],a.model)
        if not np.isfinite(matrix).all():
            raise ValueError('invalid embeddings')
        tmp = a.index.with_suffix('.tmp')
        with tmp.open('wb') as f:
            np.savez(f, rows=json.dumps(rows, ensure_ascii=False), size=len(books), model=digest, matrix=matrix)
        tmp.replace(a.index)
        print(len(books),len(summaries),matrix.shape)
        return
    with np.load(a.index,allow_pickle=False) as data:
        if data['model'].item()!=digest:
            raise ValueError('model changed, rebuild index')
        rows = json.loads(data['rows'].item())
        size, matrix = int(data['size']), data['matrix']

    topics = {r['topic'] for r in rows[size:]}
    def search(query, topic=None):
        scores = matrix @ embed([query],a.model)[0]
        def top(lo,hi):
            candidates = np.arange(lo,hi)
            if topic and lo == size:
                candidates = np.array([i for i in candidates if rows[i]['topic']==topic])
            ids = candidates[np.argsort(-scores[candidates],kind='stable')[:6]]
            return [dict(rows[i], score=round(float(scores[i]),5)) for i in ids]
        return dict(books=top(0,size),summaries=top(size,len(rows)))

    if a.query:
        print(json.dumps(search(a.query),ensure_ascii=False))
        return

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            if self.path!='/search' or not 0<int(self.headers.get('Content-Length','0'))<=1024:
                return self.send_error(400)
            try:
                request=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
                query=request['query']
                topic=request.get('topic')
                if topic is not None and topic not in topics:
                    raise ValueError()
                if not isinstance(query,str) or not 1<=len(query.strip())<=80:
                    raise ValueError()
            except (ValueError, TypeError, KeyError):
                return self.send_error(400)
            body=json.dumps(search(query,topic),ensure_ascii=False).encode()
            self.send_response(200)
            self.send_header('Content-Type','application/json; charset=utf-8')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
    HTTPServer(('127.0.0.1',a.port),Handler).serve_forever()


if __name__=='__main__':
    main()
