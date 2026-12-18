"""Build a local seek index for Ouranic final-edition. Python 3.11+, zstandard."""
import argparse
import concurrent.futures
import gzip
import hashlib
import json
import os
from pathlib import Path
import tempfile
import urllib.request
import urllib.error
import zstandard

BASE = 'https://github.com/Renhuai123/ziwei-doushu/releases/download/final-edition/'
MANIFEST = 'ee6b26647853886431531c3ef3b80e824b1e7cebf3ce298fa34fcd12b6d3e7dd'
PALACES = '命宫 兄弟 夫妻 子女 财帛 疾厄 迁移 仆役 官禄 田宅 福德 父母'.split()
STARS = '紫微 天机 太阳 武曲 天同 廉贞 天府 太阴 贪狼 巨门 天相 天梁 七杀 破军'.split()


def asset(root, name, sha):
    path = root / name
    source = path if path.exists() else root / (name + '.download')
    if source != path:
        offset = source.stat().st_size if source.exists() else 0
        request = urllib.request.Request(BASE + name)
        if offset:
            request.add_header('Range', f'bytes={offset}-')
        try:
            response = urllib.request.urlopen(request, timeout=180)
        except urllib.error.HTTPError as error:
            if error.code != 416 or not offset:
                raise
            response = urllib.request.urlopen(BASE + name, timeout=180)
        with response:
            partial = response.status == 206
            if partial and not response.headers.get('Content-Range', '').startswith(f'bytes {offset}-'):
                raise ValueError(f'{name} 起始偏移不符')
            with source.open('ab' if partial else 'wb') as out:
                while chunk := response.read(2**20):
                    out.write(chunk)
    with source.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != sha:
            if source != path:
                source.unlink()
            raise ValueError(f'{name} SHA-256 不匹配')
    if source != path:
        source.replace(path)
    return path


def rows(source):
    # Reuse a buffer; a complete line is typically 4.5 MB. Only copy the natal and flow12 sections.
    buf = bytearray(16 << 20)
    n = 0
    with zstandard.ZstdDecompressor(max_window_size=2**28).stream_reader(source) as stream:
        while read := stream.readinto(memoryview(buf)[n:]):
            n += read
            start = 0
            while (end := buf.find(b'\n', start, n)) >= 0:
                yield buf, start, end
                start = end + 1
            n -= start
            if n == len(buf):
                raise ValueError('分片行超长')
            if start:
                buf[:n] = memoryview(buf)[start:start+n]
        if n:
            yield buf, 0, n


def encode(data):
    palaces = {p['palace']: p for p in data['flow12']}
    signature = []
    features = []
    for name in PALACES:
        p = palaces[name]
        signature.append(sum(1 << STARS.index(s[:2]) for s in p['major']))
        features.append([p['major'], p['lucky'], p['sha']])
    summary = {}
    for topic, text in data['natal'].items():
        headline = text.partition('**【一句话定调】**')[2].strip().split('\n', 1)[0]
        summary[topic] = (headline or text.split('\n\n')[1])[:240].replace('**', '')
    return signature, {'k': data['k'], 'brief': summary, 'features': features,
                       'wxj': data['wxj'], 'ming': data['mingBranch'], 'shen': data['shenBranch']}


def build(root, shard, full=False, discard=False):
    target = root / 'idx' / str(shard['jz'])
    if (target / 'ready').exists() and (not full or (target / 'full').exists()):
        return
    target.mkdir(parents=True, exist_ok=True)
    file = root / shard['file']
    downloaded = not file.exists()
    asset(root, shard['file'], shard['sha256'])
    index = {}
    with tempfile.TemporaryDirectory(dir=target) as folder:
        tmp = Path(folder)
        with file.open('rb') as source, (tmp / 'brief.bin').open('wb') as out:
            for buf, start, end in rows(source):
                left = buf.index(b',"daxian":', start, end)
                right = buf.rindex(b',"flow12":', left, end)
                d = json.loads(buf[start:left] + buf[right:end])
                k = d['k']
                if d['engine'] != 'ouranic-v3.2' or d['jz'] != shard['jz'] or k in index or len(d['natal']) != 13:
                    raise ValueError(k)
                signature, record = encode(d)
                blob = gzip.compress(json.dumps(record, ensure_ascii=False, separators=(',', ':')).encode(), 1, mtime=0)
                index[k] = [out.tell(), len(blob), signature]
                out.write(blob)
                if full:
                    dest = root / (k + '.json.gz')
                    if not dest.exists():
                        part = tmp / dest.name
                        part.write_bytes(gzip.compress(memoryview(buf)[start:end], 1, mtime=0))
                        part.replace(dest)
        if len(index) != shard['charts']:
            raise ValueError(f'{file}: {len(index)} 条')
        (tmp / 'keys.json').write_text(json.dumps(index, separators=(',', ':')))
        for name in ('brief.bin', 'keys.json'):
            (tmp / name).replace(target / name)
        if full:
            (target / 'full').touch()
        (target / 'ready').write_text(shard['sha256'])
    if discard and downloaded:
        file.unlink()
    print(shard['file'], len(index), flush=True)


def neighbors(root):
    # One deterministic representative per signature per available shard.
    groups = {}
    for folder in sorted((root / 'idx').glob('*/ready'), key=lambda p:int(p.parent.name)):
        rows = json.loads((folder.parent / 'keys.json').read_text())
        first = {}
        for k, (off, length, sig) in rows.items():
            first.setdefault(','.join(map(str, sig)), [k, off, length])
        for sig, pointer in first.items():
            groups.setdefault(sig, []).append(pointer)
    path = root / 'idx' / 'neighbors.json'
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(groups, separators=(',', ':')))
    tmp.replace(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path(os.environ.get('ZIWEI_DATA_DIR','./data')))
    parser.add_argument('--jobs', type=int, default=1)
    parser.add_argument('--merge', action='store_true', help='仅更新已建分片的跨盘检索表')
    parser.add_argument('--full', action='store_true', help='同时展开所有正文，需要数百 GB 空间')
    parser.add_argument('--discard-download', action='store_true', help='只删除本次命令新下载且完成索引的压缩分片')
    parser.add_argument('ids', type=int, nargs='*', choices=range(60))
    args = parser.parse_args()
    args.root.mkdir(parents=True, exist_ok=True)
    if args.merge:
        neighbors(args.root)
        return
    manifest = json.loads(asset(args.root, 'MANIFEST.json', MANIFEST).read_bytes())
    with concurrent.futures.ThreadPoolExecutor(args.jobs) as pool:
        tasks = [pool.submit(build, args.root, s, args.full, args.discard_download)
                 for s in manifest['shards'] if not args.ids or s['jz'] in args.ids]
        for task in concurrent.futures.as_completed(tasks):
            task.result()
    neighbors(args.root)


if __name__ == '__main__':
    main()
