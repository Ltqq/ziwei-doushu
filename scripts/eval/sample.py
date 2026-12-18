"""Stream verified Ouranic v3.2 shards. Only derived samples belong in the local cache."""
import hashlib
import json
from pathlib import Path
import random
import subprocess
import sys

root = Path(sys.argv[1])
manifest = (root / "MANIFEST.json").read_bytes()
assert hashlib.sha256(manifest).hexdigest() == "ee6b26647853886431531c3ef3b80e824b1e7cebf3ce298fa34fcd12b6d3e7dd"
jz = int(sys.argv[2])
info = next(s for s in json.loads(manifest)["shards"] if s["jz"] == jz)
path = root / info["file"]
with path.open("rb") as f:
    if hashlib.file_digest(f, "sha256").hexdigest() != info["sha256"]:
        raise ValueError("分片校验失败")
keys = [f"{jz:02}-{m:02}-{d:02}-{h}-{g}" for m in range(1, 13)
        for d in range(1, 29) for h in range(12) for g in ("male", "female")]
wanted = set(random.Random(37+jz).sample(keys, 5000))
with subprocess.Popen(["zstd", "-dc", "--long=27", path], stdout=subprocess.PIPE) as proc:
    for row in proc.stdout:
        key = row[:90].split(b'"', 4)[3].decode()
        if key not in wanted:
            continue
        wanted.remove(key)
        # The two slices avoid decoding the decade and annual essays (~4MB per chart).
        data = json.loads(row[:row.index(b',"daxian":')] + row[row.rindex(b',"flow12":'):])
        data["natal"] = {k:v.split("**【经典出处】**")[0][:650] for k,v in data["natal"].items()}
        data["flow12"] = [[x["b"],x["palace"],x["major"]] for x in data["flow12"]]
        print(json.dumps(data,ensure_ascii=False))
    if proc.wait() or wanted:
        raise ValueError(f"分片不全，缺少 {len(wanted)} 张盘")
