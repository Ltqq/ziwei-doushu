"""Read verified final-edition shards. Store only per-shard counters, then merge."""
import argparse
import json
from collections import Counter
from pathlib import Path
import subprocess
from index_shards import MANIFEST, asset, PALACES

def aggregate(folder,manifest,executable,discard):
    counts=Counter()
    for shard in sorted(manifest["shards"],key=lambda s:s["jz"]):
        name=shard["file"]
        cache=folder/(name+".tsv")
        if not cache.exists():
            exists=(folder/name).exists()
            path=asset(folder,name,shard["sha256"])
            tmp=cache.with_suffix(".partial")
            with subprocess.Popen(["zstd","-dc","--long=27",path],stdout=subprocess.PIPE) as z, tmp.open("wb") as out:
                subprocess.run([executable],stdin=z.stdout,stdout=out,check=True)
                if z.wait():
                    raise RuntimeError(name)
            tmp.replace(cache)
            if discard and not exists:
                path.unlink()
        rows=Counter({k:int(v) for k,v in (line.split("\t") for line in cache.read_text().splitlines())})
        for layer,n in [("year",120),("decade",12)]:
            if sum(v for k,v in rows.items() if k.startswith(layer+"/"))!=n*shard["charts"]:
                raise ValueError(name)
        counts.update(rows)
    return counts

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("root",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--exe",type=Path,default=Path("./body"))
    parser.add_argument("--discard-download",action="store_true")
    args=parser.parse_args()
    args.root.mkdir(parents=True,exist_ok=True)
    manifest=json.loads(asset(args.root,"MANIFEST.json",MANIFEST).read_text())
    counts=aggregate(args.root,manifest,args.exe.resolve(),args.discard_download)
    table={}
    for key,value in sorted(counts.items()):
        layer,topic,metric=key.split("/",2)
        if layer!="natal" and topic not in PALACES:
            raise ValueError(key)
        table.setdefault(layer,{}).setdefault(topic,{})[metric]=value
    args.output.write_text(json.dumps(table,ensure_ascii=False,indent=2)+"\n")
