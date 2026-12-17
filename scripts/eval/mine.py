"""Discover associations in the public text. No prediction labels or user birth records."""
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import argparse
import gzip
import json
import re
from index_shards import PALACES

TOPICS = dict(zip('overview family love children wealth health move friends career home spirit parents'.split(), PALACES))
TOPICS['personality'] = '命宫'
TERMS = {
    '沟通分歧': '争执|口舌|争论|是非|争吵|冲突|吵架|拌嘴|说话|沟通',
    '独立决策': '独立|自主|自己做主|单干|主见|自己拿主意|自己决定',
    '管理分工': '领导|管理|掌权|主导|主事|带队|掌事|掌管|管人|带人',
    '外部支持': '贵人|提拔|提携|扶持|相助|帮忙|帮你|助力|照应|帮手',
    '资源积累': '守财|积蓄|储蓄|积财|存钱|攒钱|留得住|存下|守得住',
    '开支与损耗': '漏财|破财|散财|花钱|开销|耗财|支出|花出去',
    '迁居与外出': '迁居|出门|搬家|外地|出外|远方|异乡|外出|在外',
    '计划变动': '变动|多变|变化|反复|转折|波折|变来变去|起伏|转行',
    '压力与休息': '压力|操劳|劳心|劳碌|辛劳|休息|忙碌|操心|疲累|劳累',
    '安定与节奏': '安稳|稳定|踏实|平稳|求稳|稳当|安定',
    '规划思考': '思考|心思|脑子|主意多|筹划|计划|想得多|思虑|谋划',
    '关系节奏': '晚婚|迟婚|晚成婚|结婚晚|晚一点|晚些|早婚|晚点结婚',
    '相处距离': '分离|聚少离多|分居|异地|独处|孤单|孤僻|疏远|距离',
    '人际往来': '人缘|人际|交际|应酬|交朋友|社交|人脉',
}
FIND = re.compile('|'.join(f'(?P<t{i}>{v})' for i, v in enumerate(TERMS.values())))
LABELS = list(TERMS)


def count_shard(folder):
    cache = folder / 'associations-v1.json'
    if cache.exists():
        return json.loads(cache.read_text())
    counts = defaultdict(Counter)
    keys = json.loads((folder / 'keys.json').read_text())
    with (folder / 'brief.bin').open('rb') as f:
        for key, (off, size, _) in keys.items():
            f.seek(off)
            d = json.loads(gzip.decompress(f.read(size)))
            if d['k'] != key:
                raise ValueError('索引偏移不一致')
            for topic, brief in d['brief'].items():
                if topic == 'health':
                    continue
                i = PALACES.index(TOPICS[topic])
                stars, lucky, sha = d['features'][i]
                borrowed = not stars
                main = stars or d['features'][(i + 6) % 12][0]
                base = ('借' if borrowed else '坐') + '、'.join(sorted(x[:2] for x in main))
                features = ['*', base]
                features.extend(base + '/' + s[:2] for s in lucky + sha)
                features.extend(base + '/' + s for s in main if '(' in s or '化' in s)
                tags = {LABELS[int(m.lastgroup[1:])] for m in FIND.finditer(brief)}
                for feature in features:
                    bucket = counts[topic + ':' + feature]
                    bucket['*'] += 1
                    for tag in tags:
                        bucket[tag] += 1
    tmp = cache.with_suffix('.tmp')
    tmp.write_text(json.dumps(counts, ensure_ascii=False))
    tmp.replace(cache)
    return counts


def mine(root, out, jobs):
    train, test = defaultdict(Counter), defaultdict(Counter)
    folders = [root / 'idx' / str(i) for i in range(60)]
    if not all((p / 'ready').exists() for p in folders):
        raise SystemExit('需要全部 60 片完成后才可发布候选规则')
    with ProcessPoolExecutor(jobs) as pool:
        for i, counts in enumerate(pool.map(count_shard, folders)):
            group = train if i < 48 else test
            for key, bucket in counts.items():
                group[key].update(bucket)
    rules = {}
    for key, counts in sorted(train.items()):
        topic, feature = key.split(':')
        if feature == '*' or counts['*'] < 200:
            continue
        related = feature.partition('/')[0] if '/' in feature else '*'
        base = topic + ':' + related
        def rates(group, tag):
            a, b = group[key], group[base]
            return [a[tag], a['*'], b[tag], b['*']]
        def gain(r):
            return r[0] / r[1] - r[2] / r[3] if r[1] and r[3] else -1
        # Freeze the candidate before looking at the last twelve shards.
        tag = max(TERMS, key=lambda x: gain(rates(train, x)))
        a, b = rates(train, tag), rates(test, tag)
        if gain(a) >= .12 and b[1] >= 50 and gain(b) >= .08 and b[0] >= 20:
            rules[key] = dict(tag=tag, train=a, holdout=b)
    summary = dict(charts=train['career:*']['*']+test['career:*']['*'], rules=rules)
    out.write_text(json.dumps(summary, ensure_ascii=False, separators=(',', ':'))+'\n')
    print(summary['charts'], 'charts,', len(rules), 'associations')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--jobs',type=int,default=3)
    args = parser.parse_args()
    mine(args.root,args.output,args.jobs)
