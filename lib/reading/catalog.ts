import 'server-only';
import { similarity } from './retrieve';
import { open, readFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { TOPIC_PALACE_NAME, type TopicKey } from '../ziwei/db-analysis';
import type { ZiweiChart } from '../ziwei/types';

type Entry = [number, number, number[]];
type Shard = Record<string, Entry>;
interface Brief {
  k: string;
  wxj: string;
  ming: number;
  shen: number;
  brief: Record<TopicKey, string>;
  features: [string[], string[], string[]][];
}
const palaces = '命宫 兄弟 夫妻 子女 财帛 疾厄 迁移 仆役 官禄 田宅 福德 父母'.split(' ');
const cached = new Map<string, Shard>();
async function shard(dir: string) {
  const hit = cached.get(dir);
  if (hit) return hit;
  try {
    await access(join(dir, 'ready'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
  const rows: Shard = JSON.parse(await readFile(join(dir, 'keys.json'), 'utf8'));
  if (cached.size >= 4) cached.delete(cached.keys().next().value!);
  cached.set(dir, rows);
  return rows;
}

type Pointer = [string, number, number];
async function readBrief(root: string, [k, offset, length]: Pointer): Promise<Brief> {
  const file = await open(join(root, String(Number(k.slice(0, 2))), 'brief.bin'), 'r');
  try {
    const buffer = Buffer.alloc(length);
    let pos = 0;
    while (pos < length) {
      const { bytesRead } = await file.read(buffer, pos, length - pos, offset + pos);
      if (!bytesRead) throw Error('摘要索引不完整');
      pos += bytesRead;
    }
    const data: Brief = JSON.parse(gunzipSync(buffer).toString());
    if (data.k !== k) throw Error('摘要索引偏移不符');
    return data;
  } finally {
    await file.close();
  }
}
export async function examples(c: ZiweiChart, key: string, topic: TopicKey) {
  const root = join(process.env.ZIWEI_DATA_DIR || './data', 'idx');
  const rows = await shard(join(root, String(Number(key.slice(0, 2)))));
  if (!rows?.[key]) return null;
  const [start, length, sig] = rows[key];
  const index = palaces.indexOf(TOPIC_PALACE_NAME[topic]);
  const exact = await readBrief(root, [key, start, length]);
  if (exact.wxj !== c.wuxingJuName || exact.ming !== c.mingGongBranch || exact.shen !== c.shenGongBranch)
    return null;
  let candidates: Pointer[] = [];
  try {
    const catalog = JSON.parse(await readFile(join(root, 'neighbors.json'), 'utf8'));
    candidates = catalog[sig.join(',')] ?? [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  const target = exact.features[index].flat();
  const similar = [];
  const seen = new Set([exact.brief[topic]]);
  for (const pointer of candidates) {
    if (pointer[0] === key) continue;
    const other = await readBrief(root, pointer);
    const quote = other.brief[topic];
    if (!quote || seen.has(quote)) continue;
    const stars = other.features[index].flat();
    const added = stars.filter((x) => !target.includes(x));
    const absent = target.filter((x) => !stars.includes(x));
    if (!added.length && !absent.length) continue;
    similar.push({ k: other.k, added, absent, quote });
    seen.add(quote);
    if (similar.length === 16) break;
  }
  const scores = await similarity(
    exact.brief[topic],
    similar.map((x) => x.quote),
  );
  const ranked = similar
    .map((x, i) => ({ x, score: scores[i] + 0.2 / (x.added.length + x.absent.length) }))
    .sort((a, b) => b.score - a.score);
  return {
    quote: exact.brief[topic],
    palace: palaces[index],
    similar: ranked.slice(0, 2).map((r) => r.x),
  };
}
