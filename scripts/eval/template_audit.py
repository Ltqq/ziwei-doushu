"""Count repeated summaries across all shards. SQLite stores public text only."""
import argparse,sqlite3,json,gzip
from pathlib import Path
from index_shards import asset,MANIFEST

def audit(root,database):
    conn=sqlite3.connect(database)
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS templates(id INTEGER PRIMARY KEY,topic TEXT NOT NULL,text TEXT NOT NULL,
          uses INTEGER NOT NULL,example TEXT NOT NULL,UNIQUE(topic,text));
        CREATE TABLE IF NOT EXISTS processed(id INTEGER PRIMARY KEY,sha TEXT NOT NULL);
    """)
    for s in json.loads(asset(root,'MANIFEST.json',MANIFEST).read_text())['shards']:
        idx=s['jz']
        folder=root/'idx'/str(idx)
        if (folder/'ready').read_text()!=s['sha256']:
            raise ValueError(idx)
        if conn.execute("SELECT 1 FROM processed WHERE id=? AND sha=?",(idx,s['sha256'])).fetchone():
            continue
        with conn,(folder/'brief.bin').open('rb') as f:
            counts={}
            for key,(offset,length,_) in json.loads((folder/'keys.json').read_text()).items():
                f.seek(offset)
                row=json.loads(gzip.decompress(f.read(length)))
                if row['k']!=key: raise ValueError(key)
                for topic,quote in row['brief'].items():
                    group=counts.setdefault((topic,quote),[0,key])
                    group[0]+=1
            conn.executemany("""INSERT INTO templates(topic,text,uses,example) VALUES(?,?,?,?)
                ON CONFLICT(topic,text) DO UPDATE SET uses=uses+excluded.uses""",
                ((topic,text,n,k) for (topic,text),(n,k) in counts.items()))
            conn.execute("INSERT INTO processed VALUES(?,?)",(idx,s['sha256']))
        print(idx,flush=True)
    if conn.execute('SELECT sum(uses) FROM templates').fetchone()[0]!=6739200:
        raise ValueError('摘要数不符')
    with conn:
        conn.execute("CREATE VIRTUAL TABLE IF NOT EXISTS corpus USING fts5(text,content='templates',content_rowid='id',tokenize='trigram')")
        conn.execute("INSERT INTO corpus(corpus) VALUES('rebuild')")
    rows=conn.execute("SELECT topic,count(*),sum(uses),max(uses) FROM templates GROUP BY topic ORDER BY topic")
    result={topic:dict(distinct=n,rows=total,most_frequent=peak) for topic,n,total,peak in rows}
    conn.close()
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    metrics=audit(args.root,args.root/'templates-v1.db')
    args.output.write_text(json.dumps(metrics,indent=2)+'\n')
